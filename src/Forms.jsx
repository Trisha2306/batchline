import { useEffect, useRef, useState } from 'react'
import { X, Plus } from 'lucide-react'
import { available, held, remaining } from '../shared/ledger.js'

const titles = {
  receive: 'Receive a lot', bake: 'Record a bake', send: 'Dispatch units',
  hold: 'Place lot on hold', confirm: 'Record counter response'
}

function Field({ label, name, max = 64, numeric, placeholder }) {
  return <label>{label}
    <input name={name} required placeholder={placeholder}
      {...(numeric ? { type: 'number', min: 1, max: 1000000, step: 1 } : { maxLength: max })} />
  </label>
}

function Bake({ state, selected }) {
  const lots = state.lots.filter(l => !l.hold && remaining(state, l))
  const [rows, setRows] = useState([0])
  return <>
    <Field label="Product" name="name" placeholder="e.g. Almond biscuits" />
    <Field label="Units baked" name="units" numeric />
    <fieldset>
      <legend>Ingredients used</legend>
      {rows.map((row, i) => <div className="inputRow" key={row}>
        <select aria-label={'Lot ' + (i + 1)} name="lotId"
          defaultValue={i === 0 && lots.some(l => l.id === selected) ? selected : ''} required>
          <option value="">Choose lot</option>
          {lots.map(l => <option value={l.id} key={l.id}>
            {l.code} · {l.name} ({remaining(state, l)} g)
          </option>)}
        </select>
        <input name="grams" type="number" min="1" max="1000000" required placeholder="g"
          aria-label={'Grams ' + (i + 1)} />
        {rows.length > 1 && <button type="button" aria-label={'Remove lot ' + (i + 1)}
          onClick={() => setRows(rows.filter(n => n !== row))}><X size={16} /></button>}
      </div>)}
      {rows.length < Math.min(lots.length, 12) && <button type="button"
        onClick={() => setRows([...rows, rows.at(-1) + 1])}><Plus size={14} /> Add ingredient</button>}
    </fieldset>
  </>
}

function fields(form, task) {
  const data = new FormData(form)
  const values = Object.fromEntries(data)
  if (task.type === 'bake') {
    const weights = data.getAll('grams')
    return { ...task, name: values.name, units: Number(values.units),
      inputs: data.getAll('lotId').map((lotId, i) => ({ lotId: Number(lotId), grams: Number(weights[i]) })) }
  }
  for (const name of ['grams', 'units', 'batchId']) {
    if (name in values) values[name] = Number(values[name])
  }
  return { ...task, ...values }
}

export function Editor({ task, state, lot, close, submit, error, busy }) {
  const dialog = useRef(null)
  useEffect(() => {
    const node = dialog.current
    node.showModal()
    return () => node.close()
  }, [])
  const batches = state.batches.filter(b => !held(state, b) && available(state, b))
  return <dialog ref={dialog} aria-labelledby="title" onCancel={e => { e.preventDefault(); if (!busy) close() }}>
    <form onSubmit={e => { e.preventDefault(); submit(fields(e.currentTarget, task)) }}>
      <div className="row"><h2 id="title">{titles[task.type]}</h2>
        <button type="button" disabled={busy} onClick={close} aria-label="Close"><X size={19} /></button>
      </div>
      {task.type === 'receive' && <>
        <Field label="Ingredient" name="name" />
        <Field label="Supplier" name="supplier" />
        <Field label="Lot code" name="code" />
        <Field label="Weight in grams" name="grams" numeric />
      </>}
      {task.type === 'bake' && <Bake state={state} selected={lot?.id} />}
      {task.type === 'send' && <>
        <label>Batch<select name="batchId" defaultValue={task.batchId || ''} required>
          <option value="">Choose batch</option>
          {batches.map(b => <option key={b.id} value={b.id}>B{b.id} · {b.name} ({available(state, b)} left)</option>)}
        </select></label>
        <Field label="Destination" name="counter" placeholder="e.g. Park Street" />
        <Field label="Units to send" name="units" numeric />
      </>}
      {task.type === 'hold' && <>
        <p>This stops new bakes using {lot.code} and blocks dispatch of every batch made with it. You cannot undo this hold.</p>
        <Field label="Reason for hold" name="reason" max={200} placeholder="e.g. Supplier recall notice" />
      </>}
      {task.type === 'confirm' && <>
        <p>{task.counter} · {task.units} units. Record what the counter reported, including any units already sold.</p>
        <Field label="Counter response" name="note" max={200} placeholder="e.g. 12 isolated, 8 sold" />
      </>}
      {error && <p role="alert">{error}</p>}
      <button className={task.type === 'hold' ? 'danger' : 'primary'} disabled={busy}>
        {busy ? 'Saving…' : titles[task.type]}
      </button>
    </form>
  </dialog>
}
