'use client'
import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { QUOTE_STATUSES, quoteStats, sortQuotes, sortRowsBy, type Quote, type QuoteStatus } from '@/lib/todo'
import { chipStyle } from '@/lib/tasks'
import { todoAction } from '@/app/(app)/taches/actions'
import { DateCell } from '@/components/date-cell'
import { DeleteCell, EditText, SortTh, fd, useColSort } from '@/components/todo-cells'

type QKey = 'name' | 'client' | 'status' | 'sent_on' | 'decided_on' | 'notes'
const Q_ORDER = QUOTE_STATUSES.map((s) => s.key)

export function QuotesTable({ items: initial, clients }: { items: Quote[]; clients: string[] }) {
  const router = useRouter()
  const [items, setItems] = useState(initial)
  const [filter, setFilter] = useState<QuoteStatus | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [, start] = useTransition()
  useEffect(() => setItems(initial), [initial])

  const stats = quoteStats(items)
  const [sort, changeSort] = useColSort<QKey>('shebam_quotes_sort')
  const rows = sortRowsBy(sortQuotes(items).filter((q) => !filter || q.status === filter), sort,
    (q, k) => (k === 'status' ? Q_ORDER.indexOf(q.status) : q[k]))

  function save(q: Quote, patch: Partial<Quote>) {
    setItems((xs) => xs.map((x) => (x.id === q.id ? { ...x, ...patch } : x)))
    start(async () => { const r = await todoAction(fd('quotes', 'update', q.id, patch)); setError(r.error ?? null); router.refresh() })
  }
  function add() {
    start(async () => { const r = await todoAction(fd('quotes', 'add', null, { name: 'Nouveau devis' })); setError(r.error ?? null); router.refresh() })
  }
  function remove(id: string) {
    setItems((xs) => xs.filter((x) => x.id !== id))
    start(async () => { await todoAction(fd('quotes', 'delete', id)) })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Devis</h1>
        <div className="inline-flex rounded-md border p-0.5 text-sm">
          <button type="button" onClick={() => setFilter(null)} className={`rounded px-3 py-1 ${!filter ? 'bg-muted font-medium' : ''}`}>Tous ({items.length})</button>
          {QUOTE_STATUSES.map((s) => (
            <button key={s.key} type="button" onClick={() => setFilter(s.key)} className={`rounded px-3 py-1 ${filter === s.key ? 'bg-muted font-medium' : ''}`}>{s.label} ({stats[s.key]})</button>
          ))}
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => router.refresh()} title="Actualiser" className="h-9 rounded-md border px-3 text-sm hover:bg-muted">↻</button>
          <button type="button" onClick={add} className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90">+ Nouveau devis</button>
        </div>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <datalist id="quote-clients">{clients.map((c) => <option key={c} value={c} />)}</datalist>
      <div className="overflow-x-auto rounded-lg border">
        <table className="mcards w-full min-w-[820px] text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              {([['name', 'Devis'], ['client', 'Client'], ['status', 'Statut'], ['sent_on', 'Envoyé le'], ['decided_on', 'Décidé le'], ['notes', 'Notes']] as [QKey, string][])
                .map(([k, l]) => <SortTh key={k} label={l} k={k} sort={sort} onSort={changeSort} />)}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={7} className="px-3 py-8 text-center text-muted-foreground">Aucun devis ici.</td></tr>}
            {rows.map((q) => {
              const st = QUOTE_STATUSES.find((s) => s.key === q.status)!
              return (
                <tr key={q.id} className="border-b last:border-0">
                  <td data-label="Devis" data-m="wide" className="px-3 py-1.5"><EditText value={q.name} onSave={(v) => { if (v) save(q, { name: v }) }} className="font-medium" /></td>
                  <td data-label="Client" className="px-3 py-1.5"><EditText value={q.client} list="quote-clients" onSave={(v) => save(q, { client: clients.find((c) => c.toLowerCase() === v.toLowerCase()) ?? v })} /></td>
                  <td data-label="Statut" className="px-3 py-1.5">
                    <select value={q.status} onChange={(e) => save(q, { status: e.target.value as QuoteStatus, decided_on: null })}
                      className="h-7 rounded-md border-0 px-2 text-xs font-medium" style={chipStyle(st.color)}>
                      {QUOTE_STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                    </select>
                  </td>
                  <td data-label="Envoyé le" className="px-3 py-1.5"><DateCell value={q.sent_on} onChange={(v) => save(q, { sent_on: v || null })} /></td>
                  <td data-label="Décidé le" className="px-3 py-1.5">{q.status === 'pending' ? <span className="text-xs opacity-40">—</span> : <DateCell value={q.decided_on} onChange={(v) => save(q, { decided_on: v || null })} />}</td>
                  <td data-label="Notes" data-m="wide" className="px-3 py-1.5 text-xs text-muted-foreground"><EditText value={q.notes} onSave={(v) => save(q, { notes: v })} /></td>
                  <td data-m="corner" className="px-2 py-1.5 text-right"><DeleteCell onDelete={() => remove(q.id)} /></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
