import { useCallback, useEffect, useState } from 'react'
import * as api from '../lib/api'
import { useTodoLive } from '../lib/useTodoLive'
import { sortRowsBy } from '../lib/todo'
import { PERIODS, changePeriod, currentReview, extendDate, remaining, reviewDate, splitAccompaniments, type Accompaniment } from '../lib/renewal'
import DateCell from '../components/DateCell'
import { DeleteCell, EditText, SortTh, TeamCell, useColSort } from '../components/TodoCells'

type AKey = 'client' | 'subject' | 'months' | 'end_date' | 'review' | 'team' | 'notes'

export default function AccompanimentsPage() {
  const [items, setItems] = useState<Accompaniment[]>([])
  const [team, setTeam] = useState<api.TaskPerson[]>([])
  const [clients, setClients] = useState<string[]>([])
  const [me, setMe] = useState<string | null>(null)
  const [showEnded, setShowEnded] = useState(false)
  const [review, setReview] = useState<{ id: string; date: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [a, p, l, uid] = await Promise.all([api.listAccompaniments(), api.listTeam(), api.getTaskLists(), api.getUserId()])
      setItems(a); setTeam(p); setClients(l.clients.map(c => c.name)); setMe(uid); setError(null)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }, [])
  useTodoLive(load)
  useEffect(() => { load(); const f = () => load(); window.addEventListener('focus', f); return () => window.removeEventListener('focus', f) }, [load])

  const { current, ended } = splitAccompaniments(items)
  const [sort, changeSort] = useColSort<AKey>('shebam_accomp_sort')
  const byId = new Map(team.map((p) => [p.id, p.name]))
  const rows = sortRowsBy(showEnded ? ended : current, sort, (a, k) =>
    k === 'team' ? a.member_ids.map((id) => byId.get(id) ?? '').sort().join(', ') : k === 'review' ? currentReview(a.reviews, a.end_date) : a[k])

  async function guard(fn: () => Promise<unknown>) { try { await fn() } catch (e) { const m = e instanceof Error ? e.message : String(e); await load(); setError(m) } }
  const patchRow = (id: string, patch: Partial<Accompaniment>) => setItems(xs => xs.map(x => (x.id === id ? { ...x, ...patch } : x)))
  const save = (a: Accompaniment, patch: Partial<Accompaniment>) => { patchRow(a.id, patch); guard(() => api.updateTodo('accompaniments', a.id, patch)) }
  const setMembers = (a: Accompaniment, ids: string[]) => { patchRow(a.id, { member_ids: ids }); guard(() => api.setAccompanimentMembers(a.id, ids)) }
  const schedule = (a: Accompaniment, date: string) => { setReview(null); guard(async () => { await api.scheduleReview(a.id, date); await load() }) }
  const remove = (id: string) => { setItems(xs => xs.filter(x => x.id !== id)); guard(() => api.deleteTodo('accompaniments', id)) }
  const add = () => guard(async () => { await api.addTodo('accompaniments', { subject: 'Nouvel accompagnement', months: 3, end_date: extendDate(null, 3) }, me); setShowEnded(false); await load() })

  return (
    <div className="page stack16">
      <div className="row gap12 align-center">
        <h1>Accompagnements</h1>
        <div className="segmented segmented-wide">
          <button className={!showEnded ? 'on' : ''} onClick={() => setShowEnded(false)}>En cours ({current.length})</button>
          <button className={showEnded ? 'on' : ''} onClick={() => setShowEnded(true)}>Terminés ({ended.length})</button>
        </div>
        <div className="spacer" />
        <button className="btn btn-accent" onClick={add}>+ Nouvel accompagnement</button>
      </div>
      {error && <p role="alert" className="error">{error}</p>}
      <datalist id="acc-clients">{clients.map(c => <option key={c} value={c} />)}</datalist>
      <div className="tasks-table-wrap">
        <table className="tasks-table">
          <thead><tr>
            {([['client', 'Client'], ['subject', 'Accompagnement'], ['months', 'Durée'], ['end_date', 'Fin'], ['review', 'Bilan'], ['team', 'Équipe'], ['notes', 'Notes']] as [AKey, string][]).map(([k, l]) => <SortTh key={k} label={l} k={k} sort={sort} onSort={changeSort} />)}
            <th /></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={8} className="muted center" style={{ padding: 32 }}>Aucun accompagnement ici.</td></tr>}
            {rows.map((a) => {
              const left = a.end_date && !a.ended ? remaining(a.end_date) : null
              const planned = currentReview(a.reviews, a.end_date)
              const period = PERIODS.find((p) => p.months === a.months)
              return (
                <tr key={a.id}>
                  <td><EditText value={a.client} list="acc-clients" strong onSave={(v) => save(a, { client: clients.find((c) => c.toLowerCase() === v.toLowerCase()) ?? v })} /></td>
                  <td><EditText value={a.subject} onSave={(v) => { if (v) save(a, { subject: v }) }} /></td>
                  <td><select aria-label="Durée" className="cell-date" value={a.months} onChange={(e) => save(a, changePeriod(a, Number(e.target.value)))}>{PERIODS.map((p) => <option key={p.months} value={p.months}>{p.label}</option>)}</select></td>
                  <td><span className="row gap6 align-center nowrap"><DateCell value={a.end_date} onChange={(v) => save(a, { end_date: v || null })} />{left && <span className={`small ${left.days < 0 ? 'text-red strong' : left.days <= 30 ? 'strong' : 'muted'}`} style={left.days >= 0 && left.days <= 30 ? { color: '#d97706' } : undefined}>{left.days < 0 ? 'terminé ' : ''}{left.label}</span>}</span></td>
                  <td>{planned ? <span className="muted small">📅 {planned.split('-').reverse().join('/')}</span>
                    : a.ended || !a.end_date ? <span className="muted small">—</span>
                    : review?.id === a.id ? (
                      <span className="row gap6 align-center nowrap">
                        <input type="date" aria-label="Date du bilan" className="cell-date" value={review.date} onChange={(e) => setReview({ id: a.id, date: e.target.value })} />
                        <button type="button" className="btn btn-bordered btn-small" disabled={!review.date} onClick={() => schedule(a, review.date)}>Créer</button>
                        <button type="button" title="Annuler" className="muted small" onClick={() => setReview(null)}>✕</button>
                      </span>
                    ) : <button type="button" className="btn btn-bordered btn-small" onClick={() => setReview({ id: a.id, date: reviewDate(a.end_date!, a.months) })}>📅 Programmer</button>}</td>
                  <td><TeamCell ids={a.member_ids} team={team} onChange={(ids) => setMembers(a, ids)} /></td>
                  <td className="muted small"><EditText value={a.notes} onSave={(v) => save(a, { notes: v || null })} /></td>
                  <td className="right nowrap">
                    <span className="row gap6 align-center nowrap">
                      {!a.ended && a.end_date && <button type="button" className="btn btn-bordered btn-small" title={`Ajoute une période : nouvelle fin le ${extendDate(a.end_date, a.months).split('-').reverse().join('/')}`} onClick={() => save(a, { end_date: extendDate(a.end_date, a.months) })}>Prolonger {period?.extend}</button>}
                      <button type="button" className="btn btn-bordered btn-small" onClick={() => save(a, { ended: !a.ended })}>{a.ended ? '↺ En cours' : 'Terminer'}</button>
                      <DeleteCell onDelete={() => remove(a.id)} />
                    </span>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
