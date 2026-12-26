import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, empty, trace, remaining, available, held } from '../shared/ledger.js'
import { sample } from '../shared/sample.js'

const act = (state, action) => apply(state, { ...action, revision: state.revision })
const hold = { type: 'hold', lotId: 1, reason: 'Supplier notice' }

test('one ingredient reaches two batches and two destinations across three deliveries', () => {
  const state = sample()
  const result = trace(state, 1)
  assert.deepEqual(result.batches.map(b => b.id), [5, 6])
  assert.equal(result.units, 78)
  assert.equal(result.onSite, 24)
  assert.equal(result.counters, 2)
  assert.equal(result.pending, 3)
  assert.equal(remaining(state, state.lots[0]), 3050)
})

test('destination spelling does not inflate counter totals', () => {
  const state = act(sample(), { type: 'send', batchId: 6, units: 5, counter: ' park   street ' })
  assert.equal(trace(state, 1).counters, 2)
  assert.equal(trace(state, 1).deliveries.length, 4)
})

test('reject duplicate lots and failed multi-lot bakes without debiting stock', () => {
  const state = sample()
  const before = structuredClone(state)
  const input = { lotId: 1, grams: 2000 }
  const bake = { type: 'bake', name: 'Tarts', units: 10 }
  assert.throws(() => act(state, { ...bake, inputs: [input, input] }), /once/)
  assert.throws(() => act(state, { ...bake, inputs: [input, { lotId: 2, grams: 5000 }] }), /Insufficient/)
  assert.deepEqual(state, before)
})

test('hold blocks consumption and dispatch only for affected batches', () => {
  const state = act(sample(), hold)
  assert.equal(held(state, state.batches[0]), true)
  assert.equal(held(state, state.batches[2]), false)
  assert.throws(() => act(state, { type: 'bake', name: 'Cake', units: 1,
    inputs: [{ lotId: 1, grams: 100 }] }), /hold/)
  const send = { type: 'send', batchId: 5, counter: 'Market', units: 3 }
  assert.throws(() => act(state, send), /held/)
  const updated = act(state, { ...send, batchId: 7 })
  assert.equal(available(updated, updated.batches[2]), 9)
})

test('a response is attached to exactly one affected delivery', () => {
  const action = { type: 'confirm', deliveryId: 8, note: 'All isolated' }
  assert.throws(() => act(sample(), action), /No hold/)
  const state = act(act(sample(), hold), action)
  assert.equal(trace(state, 1).pending, 2)
  assert.throws(() => act(state, action), /already/)
  assert.throws(() => act(state, { ...action, deliveryId: 11 }), /No hold/)
})

test('invalid weights, duplicate lot codes and overshipping are rejected', () => {
  const receive = { type: 'receive', name: 'Salt', supplier: 'Mill', grams: 50, code: ' al-041 ' }
  assert.throws(() => act(sample(), receive), /already/)
  for (const grams of [0, -1, 1.5, '1', null]) {
    assert.throws(() => act(empty(), { ...receive, grams }), /whole number/)
  }
  assert.throws(() => act(sample(), { type: 'send', units: 13, batchId: 5, counter: 'Market' }), /exceeds/)
})
