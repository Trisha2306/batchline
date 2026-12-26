import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { MongoClient } from 'mongodb'
import { randomUUID } from 'node:crypto'
import { createApp } from './server/app.js'
import { openLedger } from './server/mongo.js'
import { sample } from './shared/sample.js'

const uri = process.env.TEST_MONGODB_URI
const client = uri && new MongoClient(uri, { serverSelectionTimeoutMS: 5000 })
const db = client?.db('batchline_browser_' + randomUUID())
let browser, server
try {
  if (client) {
    await client.connect()
    server = createApp(await openLedger(db, sample())).listen(0, '127.0.0.1')
    await once(server, 'listening')
  }
  const url = server ? 'http://127.0.0.1:' + server.address().port : 'http://127.0.0.1:4184'
  browser = await chromium.launch({ executablePath: process.env.CHROME_PATH })
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  page.setDefaultTimeout(5000)
  await page.goto(url)
  const click = name => page.getByRole('button', { name, exact: true }).click()
  const submit = () => page.locator('dialog button').last().click()
  const input = (name, value) => page.getByLabel(name, { exact: true }).fill(value)
  await click('Receive lot')
  await input('Ingredient', 'Pistachio')
  await input('Supplier', 'Green Farm')
  await input('Lot code', 'PS-11')
  await input('Weight in grams', '800')
  await submit()
  await page.getByRole('heading', { name: 'Pistachio' }).waitFor()
  await click('Record bake')
  await input('Product', 'Pistachio tart')
  await input('Units baked', '12')
  await input('Grams 1', '900')
  await submit()
  await page.getByText(/Insufficient stock/).waitFor()
  await input('Grams 1', '500')
  await submit()
  await page.getByText('Pistachio tart').waitFor()
  await page.locator('article').getByRole('button', { name: 'Dispatch' }).click()
  await input('Destination', 'North Gate')
  await input('Units to send', '10')
  await submit()
  await page.getByText('North Gate').waitFor()
  await click('Place on hold')
  await input('Reason for hold', 'Recall')
  await submit()
  await click('Record response')
  await input('Counter response', 'Ten isolated')
  await submit()
  await page.getByText(/Ten isolated/).waitFor()
  await page.reload()
  await page.getByRole('button', { name: /PS-11/ }).click()
  await page.getByText(/No outstanding responses/).waitFor()
  await page.getByText(/Ten isolated/).waitFor()
  assert.equal(await page.locator('article').getByRole('button', { name: 'Dispatch' }).count(), 0)
  await page.getByRole('button', { name: /AL-041/ }).click()
  await page.getByText('Recipe lots (3)').click()
  await page.getByRole('button', { name: /Butter · BT-219/ }).click()
  await page.getByRole('heading', { name: 'Butter' }).waitFor()
  await page.getByText('Milk rolls').waitFor()
  await page.emulateMedia({ reducedMotion: 'reduce' })
  assert.equal(await page.locator('article').first().evaluate(el => getComputedStyle(el).animationName), 'none')
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390)
  console.log('Passed: receive, reject excess, bake, dispatch, hold, response and reload at 390 px.')
} finally {
  await browser?.close()
  server?.close()
  if (client) {
    try { await db.dropDatabase() } finally { await client.close() }
  }
}
