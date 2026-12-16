'use client'
import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { PERIODS, changePeriod, currentReview, extendDate, remaining, reviewDate, splitAccompaniments, type Accompaniment } from '@/lib/renewal'
import type { Person } from '@/lib/tasks-data'
import { todoAction } from '@/app/(app)/taches/actions'
import { DateCell } from '@/components/date-cell'
import { DeleteCell, EditText, TeamCell, fd } from '@/components/todo-cells'

export function AccompanimentsCards({ items: initial, clients, team, currentUserId }: { items: Accompaniment[]; clients: string[]; team: Person[]; currentUserId: string | null }) {
  const router = useRouter()
  const [items, setItems] = useState(initial)
  const [showEnded, setShowEnded] = useState(false)
  const [review, setReview] = useState<{ id: string; date: string } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [, start] = useTransition()
  useEffect(() => setItems(initial), [initial])

  const { current, ended } = splitAccompaniments(items)
  const rows = showEnded ? ended : current

  const run = (op: string, id: string | null, data: Record<string, unknown> = {}, reload = false) => start(async () => {
    const r = await todoAction(fd('accompaniments', op, id, data))
    setError(r.error ?? null)
    if (r.error || reload) router.refresh()
  })
  const patchRow = (id: string, patch: Partial<Accompaniment>) => setItems((xs) => xs.map((x) => (x.id === id ? { ...x, ...patch } : x)))
  const save = (a: Accompaniment, patch: Partial<Accompaniment>) => { patchRow(a.id, patch); run('update', a.id, patch) }
  const setMembers = (a: Accompaniment, ids: string[]) => { patchRow(a.id, { member_ids: ids }); run('members', a.id, { member_ids: ids }) }
  const schedule = (a: Accompaniment, date: string) => { setReview(null); run('review', a.id, { date }, true) }
  const remove = (id: string) => { setItems((xs) => xs.filter((x) => x.id !== id)); run('delete', id) }
  const add = () => { setShowEnded(false); run('add', null, { subject: 'Nouvel accompagnement', months: 3, end_date: extendDate(null, 3), member_id: currentUserId }, true) }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Accompagnements</h1>
        <div className="inline-flex rounded-md border p-0.5 text-sm">
          <button type="button" onClick={() => setShowEnded(false)} className={`rounded px-3 py-1 ${!showEnded ? 'bg-muted font-medium' : ''}`}>En cours ({current.length})</button>
          <button type="button" onClick={() => setShowEnded(true)} className={`rounded px-3 py-1 ${showEnded ? 'bg-muted font-medium' : ''}`}>Terminés ({ended.length})</button>
        </div>
        <button type="button" onClick={add} className="ml-auto h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90">+ Nouvel accompagnement</button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <datalist id="acc-clients">{clients.map((c) => <option key={c} value={c} />)}</datalist>
      {rows.length === 0 && <p className="rounded-lg border px-3 py-8 text-center text-sm text-muted-foreground">Aucun accompagnement ici.</p>}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {rows.map((a) => {
          const left = a.end_date && !a.ended ? remaining(a.end_date) : null
          const planned = currentReview(a.reviews, a.end_date)
          const period = PERIODS.find((p) => p.months === a.months)
          return (
            <article key={a.id} className="flex min-w-0 flex-col gap-3 rounded-lg border bg-card p-4 text-sm shadow-sm">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <EditText value={a.client} list="acc-clients" placeholder="Client" className="text-base font-semibold" onSave={(v) => save(a, { client: clients.find((c) => c.toLowerCase() === v.toLowerCase()) ?? v })} />
                  <EditText value={a.subject} onSave={(v) => { if (v) save(a, { subject: v }) }} />
                </div>
                <DeleteCell onDelete={() => remove(a.id)} />
              </div>
              <div className="space-y-2">
                <div className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-2"><span className="text-xs text-muted-foreground">Durée</span><span><select aria-label="Durée" className="h-7 rounded-md border bg-transparent px-1 text-xs" value={a.months} onChange={(e) => save(a, changePeriod(a, Number(e.target.value)))}>{PERIODS.map((p) => <option key={p.months} value={p.months}>{p.label}</option>)}</select></span></div>
                <div className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-2"><span className="text-xs text-muted-foreground">Fin</span><span className="flex flex-wrap items-center gap-2"><DateCell value={a.end_date} onChange={(v) => save(a, { end_date: v || null })} />{left && <span className={`whitespace-nowrap text-xs ${left.days < 0 ? 'font-medium text-destructive' : left.days <= 30 ? 'font-medium text-amber-600 dark:text-amber-400' : 'text-muted-foreground'}`}>{left.days < 0 ? 'terminé ' : ''}{left.label}</span>}</span></div>
                <div className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-2"><span className="text-xs text-muted-foreground">Bilan</span><span className="flex flex-wrap items-center gap-2">
                  {planned ? <span>📅 {planned.split('-').reverse().join('/')}</span>
                    : a.ended || !a.end_date ? <span className="text-xs text-muted-foreground">—</span>
                    : review?.id === a.id ? (<>
                      <input type="date" aria-label="Date du bilan" className="h-7 rounded-md border bg-transparent px-1 text-xs" value={review.date} onChange={(e) => setReview({ id: a.id, date: e.target.value })} />
                      <button type="button" className="whitespace-nowrap rounded border px-2 py-1 text-xs hover:bg-muted" disabled={!review.date} onClick={() => schedule(a, review.date)}>Créer</button>
                      <button type="button" title="Annuler" aria-label="Annuler" className="text-xs text-muted-foreground" onClick={() => setReview(null)}>✕</button>
                    </>) : <button type="button" className="whitespace-nowrap rounded border px-2 py-1 text-xs hover:bg-muted" onClick={() => setReview({ id: a.id, date: reviewDate(a.end_date!, a.months) })}>📅 Programmer</button>}
                </span></div>
                <div className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-2"><span className="text-xs text-muted-foreground">Équipe</span><TeamCell ids={a.member_ids} team={team} onChange={(ids) => setMembers(a, ids)} /></div>
                <div className="grid grid-cols-[64px_minmax(0,1fr)] items-center gap-2"><span className="text-xs text-muted-foreground">Notes</span><EditText value={a.notes} onSave={(v) => save(a, { notes: v || null })} /></div>
              </div>
              <div className="mt-auto flex flex-wrap gap-2 border-t pt-3">
                {!a.ended && a.end_date && <button type="button" className="whitespace-nowrap rounded border px-2 py-1 text-xs hover:bg-muted" title={`Nouvelle fin le ${extendDate(a.end_date, a.months).split('-').reverse().join('/')}`} onClick={() => save(a, { end_date: extendDate(a.end_date, a.months) })}>Prolonger {period?.extend}</button>}
                <button type="button" className="whitespace-nowrap rounded border px-2 py-1 text-xs hover:bg-muted" onClick={() => save(a, { ended: !a.ended })}>{a.ended ? '↺ Remettre en cours' : 'Terminer'}</button>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
