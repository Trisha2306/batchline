import { apply } from '../shared/ledger.js'
import { sample } from '../shared/sample.js'

export const demo = import.meta.env.MODE === 'demo'
const key = 'batchline.demo.v1'

async function request(action) {
  const options = action ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(action)
  } : { cache: 'no-store' }
  const response = await fetch('/api/ledger', options)
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'The ledger could not be saved.')
  return data
}

export async function read() {
  if (!demo) return request()
  const saved = localStorage.getItem(key)
  if (saved) return JSON.parse(saved)
  const initial = sample()
  localStorage.setItem(key, JSON.stringify(initial))
  return initial
}

export async function save(action) {
  if (!demo) return request(action)
  const next = apply(await read(), action)
  localStorage.setItem(key, JSON.stringify(next))
  return next
}

export function reset() {
  if (demo) localStorage.removeItem(key)
}
