import { apply, empty } from './ledger.js'

export function sample() {
  const actions = [
    { type: 'receive', code: 'AL-041', name: 'Almond flour', supplier: 'Orchard Mill', grams: 5000 },
    { type: 'receive', code: 'BT-219', name: 'Butter', supplier: 'Hill Dairy', grams: 3000 },
    { type: 'receive', code: 'FL-732', name: 'Bread flour', supplier: 'Orchard Mill', grams: 10000 },
    { type: 'receive', code: 'CK-505', name: 'Dark chocolate', supplier: 'Cocoa House', grams: 2400 },
    { type: 'bake', name: 'Almond croissants', units: 48,
      inputs: [{ lotId: 1, grams: 1200 }, { lotId: 2, grams: 700 }, { lotId: 3, grams: 2000 }] },
    { type: 'bake', name: 'Chocolate financiers', units: 30,
      inputs: [{ lotId: 1, grams: 750 }, { lotId: 4, grams: 600 }] },
    { type: 'bake', name: 'Milk rolls', units: 24,
      inputs: [{ lotId: 3, grams: 1300 }, { lotId: 2, grams: 300 }] },
    { type: 'send', batchId: 5, counter: 'Park Street', units: 20 },
    { type: 'send', batchId: 5, counter: 'Riverside', units: 16 },
    { type: 'send', batchId: 6, counter: 'Park Street', units: 18 },
    { type: 'send', batchId: 7, counter: 'Station Road', units: 12 }
  ]
  return actions.reduce((state, item, index) => apply(state, { ...item, revision: state.revision },
    new Date(Date.now() - (actions.length - index) * 1800000).toISOString()), empty())
}
