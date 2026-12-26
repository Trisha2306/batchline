import { empty } from '../shared/ledger.js'

export async function openLedger(db, initial = empty()) {
  const collection = db.collection('ledgers')
  const key = { _id: 'bakery' }
  await collection.updateOne(key, { $setOnInsert: initial }, { upsert: true })
  return {
    read: () => collection.findOne(key, { projection: { _id: 0 } }),
    async replace(revision, updated) {
      const result = await collection.replaceOne({ ...key, revision }, updated)
      return result.matchedCount === 1
    }
  }
}
