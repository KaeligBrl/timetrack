'use client'
import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { hhmm, repeatOptions, skipDate, sortRowsBy, splitAppointments, type Appointment } from '@/lib/todo'
import { todayIso } from '@/lib/tasks'
import type { Person } from '@/lib/tasks-data'
import { todoAction } from '@/app/(app)/taches/actions'
import { DateCell } from '@/components/date-cell'
import { DeleteCell, EditText, SortTh, TeamCell, fd, useColSort } from '@/components/todo-cells'

const day = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
type AKey = 'date' | 'time' | 'repeat_weeks' | 'client' | 'place' | 'subject' | 'team' | 'notes'

export function AppointmentsTable({ items: initial, clients, team, currentUserId, places }: {
  items: Appointment[]; clients: string[]; team: Person[]; currentUserId: string | null; places: string[]
}) {
  const router = useRouter()
  const [items, setItems] = useState(initial)
  const [showPast, setShowPast] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [skipped, setSkipped] = useState<{ a: Appointment; to: string } | null>(null) // pour annuler
  const [, start] = useTransition()
  useEffect(() => setItems(initial), [initial])

  const { upcoming, past } = splitAppointments(items, todayIso())
  const [sort, changeSort] = useColSort<AKey>('shebam_rdv_sort')
  const byId = new Map(team.map((p) => [p.id, p.name]))
  const rows = sortRowsBy(showPast ? past : upcoming, sort, (a, k) =>
    k === 'date' ? `${a.date} ${hhmm(a.time) || '99:99'}` : k === 'time' ? hhmm(a.time)
    : k === 'team' ? a.member_ids.map((id) => byId.get(id) ?? '').sort().join(', ') : a[k])

  function save(a: Appointment, patch: Partial<Appointment>) {
    setItems((xs) => xs.map((x) => (x.id === a.id ? { ...x, ...patch } : x)))
    start(async () => { const r = await todoAction(fd('appointments', 'update', a.id, patch)); setError(r.error ?? null); if (r.error) router.refresh() })
  }
  function setMembers(a: Appointment, ids: string[]) {
    setItems((xs) => xs.map((x) => (x.id === a.id ? { ...x, member_ids: ids } : x)))
    start(async () => { await todoAction(fd('appointments', 'members', a.id, { member_ids: ids })) })
  }
  function add() {
    start(async () => { const r = await todoAction(fd('appointments', 'add', null, { date: todayIso(), subject: 'Rendez-vous', member_id: currentUserId })); setError(r.error ?? null); setShowPast(false); router.refresh() })
  }
  function remove(id: string) {
    setItems((xs) => xs.filter((x) => x.id !== id))
    start(async () => { await todoAction(fd('appointments', 'delete', id)) })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Rendez-vous</h1>
        <div className="inline-flex rounded-md border p-0.5 text-sm">
          <button type="button" onClick={() => setShowPast(false)} className={`rounded px-3 py-1 ${!showPast ? 'bg-muted font-medium' : ''}`}>À venir ({upcoming.filter((a) => !a.paused).length})</button>
          <button type="button" onClick={() => setShowPast(true)} className={`rounded px-3 py-1 ${showPast ? 'bg-muted font-medium' : ''}`}>Passés ({past.length})</button>
        </div>
        <div className="ml-auto flex gap-2">
          <button type="button" onClick={() => router.refresh()} title="Actualiser" className="h-9 rounded-md border px-3 text-sm hover:bg-muted">↻</button>
          <button type="button" onClick={add} className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90">+ Nouveau rendez-vous</button>
        </div>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {skipped && (
        <p role="status" className="flex flex-wrap items-center gap-2 text-sm">
          ✓ « {[skipped.a.client, skipped.a.subject].filter(Boolean).join(' · ')} » du {day(skipped.a.date)} sauté. Prochain : {day(skipped.to)}.
          <button type="button" className="font-medium text-primary hover:underline" onClick={() => { save(skipped.a, { date: skipped.a.date }); setSkipped(null) }}>Annuler</button>
        </p>
      )}
      <datalist id="rdv-clients">{clients.map((c) => <option key={c} value={c} />)}</datalist>
      <datalist id="rdv-places">{places.map((p) => <option key={p} value={p} />)}</datalist>
      <div className="overflow-x-auto rounded-lg border">
        <table className="mcards w-full min-w-[1040px] text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              {([['date', 'Date'], ['time', 'Heure'], ['repeat_weeks', 'Répétition'], ['client', 'Client'], ['place', 'Lieu'], ['subject', 'Objet'], ['team', 'Équipe'], ['notes', 'Notes']] as [AKey, string][])
                .map(([k, l]) => <SortTh key={k} label={l} k={k} sort={sort} onSort={changeSort} />)}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={9} className="px-3 py-8 text-center text-muted-foreground">Aucun rendez-vous ici.</td></tr>}
            {rows.map((a) => (
              <tr key={a.id} className={`border-b last:border-0 ${a.paused ? 'opacity-60' : a.date === todayIso() ? 'bg-primary/5' : ''}`}>
                <td data-label="Date" className="px-3 py-1.5">{a.paused ? <span className="whitespace-nowrap text-xs font-medium">En pause</span> : <DateCell value={a.date} onChange={(v) => { if (v) save(a, { date: v }) }} />}</td>
                <td data-label="Heure" className="px-3 py-1.5">
                  <input type="time" defaultValue={hhmm(a.time)} key={a.time ?? ''} className="h-7 rounded-md border bg-transparent px-1 text-xs"
                    onBlur={(e) => { if (e.target.value !== hhmm(a.time)) save(a, { time: e.target.value || null }) }} />
                </td>
                <td data-label="Répétition" className="px-3 py-1.5">
                  <select aria-label="Répétition" value={a.repeat_weeks ?? ''} className={`h-7 rounded-md border bg-transparent px-1 text-xs ${a.repeat_weeks ? '' : 'text-muted-foreground'}`}
                    onChange={(e) => save(a, { repeat_weeks: Number(e.target.value) || null, date: a.date, ...(e.target.value ? {} : { paused: false }) })}>
                    <option value="">Une seule fois</option>
                    {repeatOptions(a.date).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </td>
                <td data-label="Client" className="px-3 py-1.5"><EditText value={a.client} list="rdv-clients" onSave={(v) => save(a, { client: clients.find((c) => c.toLowerCase() === v.toLowerCase()) ?? v })} className="font-medium" /></td>
                <td data-label="Lieu" className="px-3 py-1.5"><EditText value={a.place} list="rdv-places" onSave={(v) => save(a, { place: v })} /></td>
                <td data-label="Objet" data-m="wide" className="px-3 py-1.5"><EditText value={a.subject} onSave={(v) => { if (v) save(a, { subject: v }) }} /></td>
                <td data-label="Équipe" className="px-3 py-1.5"><TeamCell ids={a.member_ids} team={team} onChange={(ids) => setMembers(a, ids)} /></td>
                <td data-label="Notes" data-m="wide" className="px-3 py-1.5 text-xs text-muted-foreground"><EditText value={a.notes} onSave={(v) => save(a, { notes: v })} /></td>
                <td data-m="corner" className="px-2 py-1.5 text-right">
                  <span className="inline-flex items-center gap-3">
                    {!showPast && !!a.repeat_weeks && (a.paused
                      ? <button type="button" title="Remettre dans les rendez-vous à venir" onClick={() => save(a, { paused: false })} className="whitespace-nowrap rounded border px-1.5 py-0.5 text-xs hover:bg-muted">▶ Reprendre</button>
                      : <>
                        <button type="button" title="Pas de rendez-vous cette fois : passe au suivant" onClick={() => { const to = skipDate(a); save(a, { date: to }); setSkipped({ a, to }) }} className="text-xs text-muted-foreground hover:underline">Sauter</button>
                        <button type="button" title="Vacances… : en pause jusqu’à ce que tu le reprennes" onClick={() => save(a, { paused: true })} className="text-xs text-muted-foreground hover:underline">Pause</button>
                      </>)}
                    {showPast
                      ? <button type="button" title="Remettre dans À venir" onClick={() => save(a, { keep_upcoming: true })} className="whitespace-nowrap rounded border px-1.5 py-0.5 text-xs hover:bg-muted">↺ À venir</button>
                      : a.keep_upcoming && a.date < todayIso() && <button type="button" title="Classer dans Passés" onClick={() => save(a, { keep_upcoming: false })} className="whitespace-nowrap text-xs text-muted-foreground hover:underline">Classer passé</button>}
                    <DeleteCell onDelete={() => remove(a.id)} />
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
