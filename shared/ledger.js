export const empty = () => ({ revision: 0, lots: [], batches: [], deliveries: [] })

export class RuleError extends Error {
  constructor(message, status = 422) {
    super(message)
    this.status = status
  }
}

function requireRule(condition, message, status) {
  if (!condition) throw new RuleError(message, status)
}

function label(value, field, max = 64) {
  const cleaned = typeof value === 'string' ? value.trim() : ''
  requireRule(cleaned && cleaned.length <= max, field + ' must be 1–' + max + ' characters.')
  return cleaned
}

function count(value, field) {
  requireRule(Number.isSafeInteger(value) && value > 0 && value <= 1000000,
    field + ' must be a whole number from 1 to 1,000,000.')
  return value
}

function lookup(list, id) {
  const item = list.find(row => row.id === id)
  requireRule(item, 'Record not found. Refresh the ledger.', 404)
  return item
}

export function remaining(state, lot) {
  return state.batches.reduce((left, batch) =>
    left - (batch.inputs.find(input => input.lotId === lot.id)?.grams ?? 0), lot.grams)
}

export function available(state, batch) {
  return state.deliveries.reduce((left, delivery) =>
    delivery.batchId === batch.id ? left - delivery.units : left, batch.units)
}

export function held(state, batch) {
  return batch.inputs.some(input =>
    state.lots.some(lot => lot.id === input.lotId && lot.hold))
}

export function trace(state, lotId) {
  const batches = state.batches.filter(batch => batch.inputs.some(i => i.lotId === lotId))
  const ids = new Set(batches.map(batch => batch.id))
  const deliveries = state.deliveries.filter(d => ids.has(d.batchId))
  return {
    batches, deliveries,
    units: batches.reduce((total, batch) => total + batch.units, 0),
    onSite: batches.reduce((total, batch) => total + available(state, batch), 0),
    counters: new Set(deliveries.map(d => d.counter.toLowerCase())).size,
    pending: deliveries.filter(d => !d.checkedAt).length
  }
}

export function apply(state, action, at = new Date().toISOString()) {
  requireRule(action && typeof action === 'object' && !Array.isArray(action), 'Invalid request.', 400)
  requireRule(action.revision === state.revision, 'The ledger has changed. Reload before saving.', 409)
  const next = structuredClone(state)
  const id = state.revision + 1
  next.revision = id
  switch (action.type) {
    case 'receive': {
      const code = label(action.code, 'Lot code').toUpperCase()
      requireRule(!state.lots.some(lot => lot.code === code), 'This lot code is already recorded.')
      next.lots.push({ id, code, name: label(action.name, 'Ingredient'),
        supplier: label(action.supplier, 'Supplier'), grams: count(action.grams, 'Weight'), at })
      break
    }
    case 'bake': {
      requireRule(Array.isArray(action.inputs) && action.inputs.length > 0 &&
        action.inputs.length <= 12, 'Use 1–12 ingredient lots.')
      const seen = new Set()
      const inputs = action.inputs.map(input => {
        const lot = lookup(state.lots, input?.lotId)
        requireRule(!seen.has(lot.id), 'List each lot only once.')
        seen.add(lot.id)
        requireRule(!lot.hold, lot.code + ' is on hold.')
        const grams = count(input.grams, 'Weight')
        requireRule(grams <= remaining(state, lot), 'Insufficient stock in ' + lot.code + '.')
        return { lotId: lot.id, grams }
      })
      next.batches.push({ id, inputs, name: label(action.name, 'Product'),
        units: count(action.units, 'Yield'), at })
      break
    }
    case 'send': {
      const batch = lookup(state.batches, action.batchId)
      requireRule(!held(state, batch), 'A held lot blocks this dispatch.')
      const units = count(action.units, 'Units')
      requireRule(units <= available(state, batch), 'Dispatch exceeds remaining units.')
      next.deliveries.push({ id, batchId: batch.id, units,
        counter: label(action.counter, 'Destination').replace(/\s+/g, ' '), at })
      break
    }
    case 'hold': {
      const lot = lookup(next.lots, action.lotId)
      requireRule(!lot.hold, 'This lot is already on hold.')
      lot.hold = { reason: label(action.reason, 'Reason', 200), at }
      break
    }
    case 'confirm': {
      const delivery = lookup(next.deliveries, action.deliveryId)
      requireRule(held(state, lookup(state.batches, delivery.batchId)), 'No hold affects this delivery.')
      requireRule(!delivery.checkedAt, 'This delivery has already been checked.')
      delivery.checkedAt = at
      delivery.note = label(action.note, 'Counter response', 200)
      break
    }
    default: throw new RuleError('Unknown operation.', 400)
  }
  return next
}
