import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowRight, Ban, Check, ChevronRight, Croissant, Info, MapPin, Plus, RefreshCw, Search, Truck, Wheat } from 'lucide-react'
import { trace, remaining, available, held } from '../shared/ledger.js'
import { demo, read, save, reset } from './service.js'
import { Editor } from './Forms.jsx'
import './style.css'

const date = value => new Date(value).toLocaleString('en-GB', {
  day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
})

function LotList({ state, active, choose }) {
  const [query, setQuery] = useState('')
  const matches = state.lots.filter(lot =>
    [lot.code, lot.name, lot.supplier].some(value => value.toLowerCase().includes(query.trim().toLowerCase())))
  return <aside>
    <div className="row"><h2><Wheat size={20} /> Pantry</h2><small>{state.lots.length} lots</small></div>
    <label className="search"><Search size={17} />
      <input type="search" placeholder="Search lots or suppliers" aria-label="Search lots or suppliers"
        value={query} onChange={e => setQuery(e.target.value)} />
    </label>
    <div className="lotList">{matches.map(lot => <button className="lot" key={lot.id} aria-pressed={lot.id === active}
      onClick={() => choose(lot.id)}>
      <span><code>{lot.code}</code>{lot.hold && <b className="flag">Held</b>}
        <strong>{lot.name}</strong><small>{lot.supplier}</small></span>
      <span className="weight">{remaining(state, lot).toLocaleString()} g <ChevronRight size={16} /></span>
    </button>)}</div>
    {!matches.length && <p>{query ? 'No matching lots.' : 'Receive a lot to start tracking stock.'}</p>}
  </aside>
}

function Batch({ batch, state, lot, deliveries, open, choose }) {
  const blocked = held(state, batch)
  const left = available(state, batch)
  const ingredients = batch.inputs.map(input => ({
    ...state.lots.find(item => item.id === input.lotId), used: input.grams
  }))
  return <article>
    <div className="batch">
      <div className="row"><code>B{batch.id} · {date(batch.at)}</code>
        {blocked && <b className="flag">Held</b>}</div>
      <h3>{batch.name}</h3>
      <small>{batch.units} baked · {ingredients.find(i => i.id === lot.id).used.toLocaleString()} g from {lot.code}</small>
      {ingredients.length > 1 && <details>
        <summary>Recipe lots ({ingredients.length})</summary>
        {ingredients.map(i => <button className="ingredient" key={i.id} onClick={() => choose(i.id)}>
          <span>{i.name} · {i.code}{i.hold && ' · Held'}</span><small>{i.used} g</small>
        </button>)}
      </details>}
      <div className="meter" aria-label={left + ' units left'}>
        <span style={{ width: (left / batch.units * 100) + '%' }} />
      </div>
      <div className="row"><strong>{left} on site</strong>
        <small>{batch.units - left} sent</small></div>
      {!blocked && left > 0 && <button className="link" onClick={() => open({ type: 'send', batchId: batch.id })}>
        Dispatch <ArrowRight size={15} /></button>}
    </div>
    <div className="destinations">
      {deliveries.length === 0 && <p>No dispatches yet</p>}
      {deliveries.map(d => <div key={d.id} className="delivery">
        <MapPin size={17} />
        <div><strong>{d.counter}</strong><small>{d.units} units · {date(d.at)}</small>
          {d.checkedAt && <p><Check size={14} /> {d.note} · {date(d.checkedAt)}</p>}
        </div>
        {blocked && !d.checkedAt && <button onClick={() => open({
          type: 'confirm', deliveryId: d.id, units: d.units, counter: d.counter
        })}>Record response</button>}
      </div>)}
    </div>
  </article>
}

function Trace({ state, lot, open, choose }) {
  const result = trace(state, lot.id)
  const left = remaining(state, lot)
  return <section className="trace" id="trace" tabIndex="-1">
    <div className="row title" key={lot.id}>
      <div><code>{lot.code} / {lot.supplier}</code><h2>{lot.name}</h2>
        <small>{lot.grams.toLocaleString()} g received · {left.toLocaleString()} g remaining · {date(lot.at)}</small>
      </div>
      {!lot.hold && <button className="outline" onClick={() => open({ type: 'hold', lotId: lot.id })}>
        <Ban size={16} /> Place on hold</button>}
    </div>
    {lot.hold && <div className="notice">
      <strong>On hold since {date(lot.hold.at)}</strong> · {lot.hold.reason}
      <p>{result.pending ? result.pending + (result.pending === 1 ? ' dispatch awaiting a response.' : ' dispatches awaiting a response.') : 'No outstanding responses.'}
        {' '}Further use and dispatch are blocked.</p>
    </div>}
    <dl>
      {[[result.batches.length, 'Batches'], [result.units, 'Units baked'],
        [result.onSite, 'On site'], [result.counters, 'Destinations']].map(([number, label]) =>
        <div key={label}><dt>{label}</dt><dd>{number}</dd></div>)}
    </dl>
    <div className="columns"><h3>From the oven</h3><h3>To the counters</h3></div>
    {result.batches.map(batch => <Batch key={batch.id} batch={batch} state={state} lot={lot}
      deliveries={result.deliveries.filter(d => d.batchId === batch.id)} open={open} choose={choose} />)}
    {!result.batches.length && <p>This lot has not been used in production.</p>}
  </section>
}

function App() {
  const [state, setState] = useState()
  const [active, setActive] = useState()
  const [task, setTask] = useState()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function refresh() {
    setBusy(true)
    setError('')
    try { setState(await read()) }
    catch { setError('Cannot read the ledger. Check the connection or browser storage.') }
    finally { setBusy(false) }
  }
  useEffect(() => { refresh() }, [])
  const lot = state?.lots.find(l => l.id === active) || state?.lots[0]
  function choose(id) {
    setActive(id)
    const panel = document.getElementById('trace')
    panel.focus({ preventScroll: true })
    if (panel.getBoundingClientRect().top < 0 || window.innerWidth <= 900) {
      panel.scrollIntoView({ block: 'start' })
    }
  }
  function close() {
    setTask(undefined)
    setError('')
  }
  async function submit(action) {
    setBusy(true)
    try {
      const updated = await save({ ...action, revision: state.revision })
      setState(updated)
      if (action.type === 'receive') setActive(updated.revision)
      if (action.type === 'bake') setActive(action.inputs[0].lotId)
      if (action.type === 'send') {
        const batch = updated.batches.find(b => b.id === action.batchId)
        if (!batch.inputs.some(i => i.lotId === lot.id)) setActive(batch.inputs[0].lotId)
      }
      close()
    } catch (e) {
      setError(e.message + ' Close and refresh to check for recent changes.')
    } finally { setBusy(false) }
  }
  return <>
    <header><div className="bar">
      <div className="brand"><Croissant size={33} strokeWidth={1.7} /> Batchline</div>
      {demo && <details className="practice">
        <summary><Info size={15} /> Practice kitchen</summary>
        <div>
          <p>Try a recall with fictional orders. Changes stay on this device.</p>
          <button disabled={busy} onClick={() => {
            if (window.confirm('Restore the original bakery records? Your practice changes will be cleared.')) {
              reset()
              setActive(undefined)
              refresh()
            }
          }}>Restart practice</button>
        </div>
      </details>}
      <button disabled={busy} onClick={refresh} aria-label="Refresh ledger"><RefreshCw size={16} /></button>
    </div></header>
    <main>
      <div className="actions">
        <div className="heading"><h1>Bake book</h1>
          <p>Trace a lot from the pantry to the counter.</p>
        </div>
        {state && <nav>
          <button className="primary" disabled={busy} onClick={() => setTask({ type: 'receive' })}>
            <Plus size={17} /> Receive lot</button>
          <button disabled={busy || !state.lots.some(l => !l.hold && remaining(state, l))}
            onClick={() => setTask({ type: 'bake' })}><Croissant size={17} /> Record bake</button>
          <button disabled={busy || !state.batches.some(b => !held(state, b) && available(state, b))}
            onClick={() => setTask({ type: 'send' })}><Truck size={17} /> Dispatch</button>
        </nav>}
      </div>
      {error && !task && <p role="alert">{error}</p>}
      {state && <div className="workspace">
        <LotList state={state} active={lot?.id} choose={choose} />
        {lot && <Trace state={state} lot={lot} open={setTask} choose={choose} />}
      </div>}
    </main>
    {task && <Editor task={task} state={state} lot={lot} close={close} submit={submit} busy={busy} error={error} />}
  </>
}

createRoot(document.getElementById('root')).render(<App />)
