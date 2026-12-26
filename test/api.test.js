import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { MongoClient } from 'mongodb'
import { randomUUID } from 'node:crypto'
import { openLedger } from '../server/mongo.js'
import { createApp } from '../server/app.js'
import { sample } from '../shared/sample.js'

async function endpoint(t, store) {
  const server = createApp(store).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const url = 'http://127.0.0.1:' + server.address().port + '/api/ledger'
  return (body, type = 'application/json') => body === undefined ? fetch(url) :
    fetch(url, { method: 'POST', headers: { 'Content-Type': type }, body: JSON.stringify(body) })
}

function memory() {
  let state = sample()
  return {
    read: () => state,
    replace(revision, next) {
      if (revision !== state.revision) return false
      state = next
      return true
    }
  }
}

test('Express returns JSON errors and leaves failed requests uncommitted', async t => {
  const request = await endpoint(t, memory())
  const initial = await (await request()).json()
  assert.equal((await request(null)).status, 400)
  assert.equal((await request({}, 'text/plain')).status, 415)
  assert.equal((await request({ type: 'hold', revision: 0 })).status, 409)
  assert.equal((await request({ type: 'hold', revision: initial.revision, lotId: 999 })).status, 404)
  assert.equal((await request({ type: 'send', revision: initial.revision, batchId: 5, units: 500 })).status, 422)
  assert.deepEqual(await (await request()).json(), initial)
})

async function race(t, store) {
  const request = await endpoint(t, store)
  const { revision } = await store.read()
  const hold = { type: 'hold', lotId: 1, reason: 'Recall', revision }
  const send = { type: 'send', batchId: 5, units: 4, counter: 'East', revision }
  const [a, b] = await Promise.all([request(hold), request(send)])
  assert.deepEqual([a.status, b.status].sort(), [200, 409])
  const saved = await store.read()
  assert.equal(saved.revision, revision + 1)
  assert.equal(Boolean(saved.lots[0].hold), a.status === 200)
  assert.equal(saved.deliveries.length, b.status === 200 ? 5 : 4)
  if (a.status === 409) assert.equal((await request({ ...hold, revision: saved.revision })).status, 200)
  const current = await store.read()
  assert.equal((await request({ ...send, revision: current.revision })).status, 422)
}

test('concurrent hold and dispatch accept exactly one write', t => race(t, memory()))

test('MongoDB preserves the winning write across a second open', {
  skip: !process.env.TEST_MONGODB_URI
}, async t => {
  const client = new MongoClient(process.env.TEST_MONGODB_URI, { serverSelectionTimeoutMS: 5000 })
  const db = client.db('batchline_test_' + randomUUID())
  t.after(async () => {
    try { await db.dropDatabase() } finally { await client.close() }
  })
  const store = await openLedger(db, sample())
  await race(t, store)
  const reopened = await openLedger(db)
  assert.deepEqual(await reopened.read(), await store.read())
})
