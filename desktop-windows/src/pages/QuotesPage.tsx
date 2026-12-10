import { useCallback, useEffect, useState } from 'react'
import * as api from '../lib/api'
import { useTodoLive } from '../lib/useTodoLive'
import { chipStyle } from '../lib/tasks'
import { QUOTE_STATUSES, quoteStats, sortQuotes, sortRowsBy, type Quote, type QuoteStatus } from '../lib/todo'
import DateCell from '../components/DateCell'
import { DeleteCell, EditText, SortTh, useColSort } from '../components/TodoCells'

type QKey = 'name' | 'client' | 'status' | 'sent_on' | 'decided_on' | 'notes'
const Q_ORDER = QUOTE_STATUSES.map(s => s.key)

export default function QuotesPage() {
  const [items, setItems] = useState<Quote[]>([])
  const [clients, setClients] = useState<string[]>([])
  const [filter, setFilter] = useState<QuoteStatus | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [q, l] = await Promise.all([api.listQuotes(), api.getTaskLists()])
      setItems(q); setClients(l.clients.map(c => c.name)); setError(null)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }, [])
  useTodoLive(load)
  useEffect(() => { load(); const f = () => load(); window.addEventListener('focus', f); return () => window.removeEventListener('focus', f) }, [load])

  async function guard(fn: () => Promise<unknown>) { try { await fn() } catch (e) { setError(e instanceof Error ? e.message : String(e)) } load() }
  function save(q: Quote, patch: Partial<Quote>) {
    setItems(xs => xs.map(x => (x.id === q.id ? { ...x, ...patch } : x)))
    guard(() => api.updateTodo('quotes', q.id, patch))
  }

  const stats = quoteStats(items)
  const [sort, changeSort] = useColSort<QKey>('shebam_quotes_sort')
  const rows = sortRowsBy(sortQuotes(items).filter(q => !filter || q.status === filter), sort, (q, k) => (k === 'status' ? Q_ORDER.indexOf(q.status) : q[k]))

  return (
    <div className="page stack16">
      <div className="row gap12 align-center">
        <h1>Devis</h1>
        <div className="segmented segmented-wide">
          <button className={!filter ? 'on' : ''} onClick={() => setFilter(null)}>Tous ({items.length})</button>
          {QUOTE_STATUSES.map(s => <button key={s.key} className={filter === s.key ? 'on' : ''} onClick={() => setFilter(s.key)}>{s.label} ({stats[s.key]})</button>)}
        </div>
        <div className="spacer" />
        <button className="btn btn-grey btn-small" title="Actualiser" onClick={load}>↻</button>
        <button className="btn btn-accent" onClick={() => guard(() => api.addTodo('quotes', { name: 'Nouveau devis' }))}>+ Nouveau devis</button>
      </div>
      {error && <p className="error">{error}</p>}
      <datalist id="quote-clients">{clients.map(c => <option key={c} value={c} />)}</datalist>
      <div className="tasks-table-wrap">
        <table className="tasks-table" style={{ minWidth: 820 }}>
          <thead><tr>
            {([['name', 'Devis'], ['client', 'Client'], ['status', 'Statut'], ['sent_on', 'Envoyé le'], ['decided_on', 'Décidé le'], ['notes', 'Notes']] as [QKey, string][])
              .map(([k, l]) => <SortTh key={k} label={l} k={k} sort={sort} onSort={changeSort} />)}
            <th /></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={7} className="muted center" style={{ padding: 32 }}>Aucun devis ici.</td></tr>}
            {rows.map(q => {
              const st = QUOTE_STATUSES.find(s => s.key === q.status)!
              return (
                <tr key={q.id}>
                  <td><EditText strong value={q.name} onSave={v => { if (v) save(q, { name: v }) }} /></td>
                  <td><EditText value={q.client} list="quote-clients" onSave={v => save(q, { client: clients.find(c => c.toLowerCase() === v.toLowerCase()) ?? v })} /></td>
                  <td>
                    <select className="cell-select" style={chipStyle(st.color)} value={q.status} onChange={e => save(q, { status: e.target.value as QuoteStatus, decided_on: null })}>
                      {QUOTE_STATUSES.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
                    </select>
                  </td>
                  <td><DateCell value={q.sent_on} onChange={v => save(q, { sent_on: v || null })} /></td>
                  <td>{q.status === 'pending' ? <span className="muted" style={{ opacity: 0.4 }}>—</span> : <DateCell value={q.decided_on} onChange={v => save(q, { decided_on: v || null })} />}</td>
                  <td className="muted small"><EditText value={q.notes} onSave={v => save(q, { notes: v })} /></td>
                  <td className="right nowrap"><DeleteCell onDelete={() => { setItems(xs => xs.filter(x => x.id !== q.id)); guard(() => api.deleteTodo('quotes', q.id)) }} /></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
