import { MongoClient } from 'mongodb'
import { createApp } from './app.js'
import { openLedger } from './mongo.js'
import { sample } from '../shared/sample.js'

const client = new MongoClient(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017',
  { serverSelectionTimeoutMS: 5000 })
try {
  await client.connect()
  const store = await openLedger(client.db('batchline'), process.env.SAMPLE === '1' ? sample() : undefined)
  const server = createApp(store).listen(3036, '127.0.0.1', () => console.log('http://127.0.0.1:3036'))
  server.on('error', async error => {
    console.error(error.message)
    await client.close()
    process.exitCode = 1
  })
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => server.close(() => client.close()))
  }
} catch (error) {
  console.error('Could not initialise MongoDB:', error.name)
  await client.close()
  process.exitCode = 1
}
