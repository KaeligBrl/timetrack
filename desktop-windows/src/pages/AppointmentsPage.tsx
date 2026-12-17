import { useCallback, useEffect, useState } from 'react'
import * as api from '../lib/api'
import { useTodoLive } from '../lib/useTodoLive'
import { todayIso } from '../lib/tasks'
import { placeText, hhmm, repeatOptions, skipDate, sortRowsBy, splitAppointments, type Appointment } from '../lib/todo'
import DateCell from '../components/DateCell'
import { DeleteCell, EditText, SortTh, TeamCell, useColSort } from '../components/TodoCells'

const day = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
type AKey = 'date' | 'time' | 'repeat_weeks' | 'client' | 'place' | 'subject' | 'team' | 'notes'

export default function AppointmentsPage() {
  const [items, setItems] = useState<Appointment[]>([])
  const [team, setTeam] = useState<api.TaskPerson[]>([])
  const [clients, setClients] = useState<string[]>([])
  const [places, setPlaces] = useState<string[]>([])
  const [me, setMe] = useState<string | null>(null)
  const [showPast, setShowPast] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [skipped, setSkipped] = useState<{ a: Appointment; to: string } | null>(null) // pour annuler

  const load = useCallback(async () => {
    try {
      const [a, p, l, uid, pl] = await Promise.all([api.listAppointments(), api.listTeam(), api.getTaskLists(), api.getUserId(), api.listPlaces()])
      setPlaces(pl.map(placeText)); setItems(a); setTeam(p); setClients(l.clients.map(c => c.name)); setMe(uid); setError(null)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }, [])
  useTodoLive(load)
  useEffect(() => { load(); const f = () => load(); window.addEventListener('focus', f); return () => window.removeEventListener('focus', f) }, [load])

  async function guard(fn: () => Promise<unknown>) { try { await fn() } catch (e) { setError(e instanceof Error ? e.message : String(e)); load() } }
  function save(a: Appointment, patch: Partial<Appointment>) {
    setItems(xs => xs.map(x => (x.id === a.id ? { ...x, ...patch } : x)))
    guard(() => api.updateTodo('appointments', a.id, patch))
  }

  const { upcoming, past } = splitAppointments(items, todayIso())
  const [sort, changeSort] = useColSort<AKey>('shebam_rdv_sort')
  const byId = new Map(team.map(p => [p.id, p.name]))
  const rows = sortRowsBy(showPast ? past : upcoming, sort, (a, k) =>
    k === 'date' ? `${a.date} ${hhmm(a.time) || '99:99'}` : k === 'time' ? hhmm(a.time)
    : k === 'team' ? a.member_ids.map(id => byId.get(id) ?? '').sort().join(', ') : a[k])

  return (
    <div className="page stack16">
      <div className="row gap12 align-center">
        <h1>Rendez-vous</h1>
        <div className="segmented segmented-wide">
          <button className={!showPast ? 'on' : ''} onClick={() => setShowPast(false)}>À venir ({upcoming.filter((a) => !a.paused).length})</button>
          <button className={showPast ? 'on' : ''} onClick={() => setShowPast(true)}>Passés ({past.length})</button>
        </div>
        <div className="spacer" />
        <button className="btn btn-grey btn-small" title="Actualiser" onClick={load}>↻</button>
        <button className="btn btn-accent" onClick={() => guard(async () => { await api.addTodo('appointments', { date: todayIso(), subject: 'Rendez-vous' }, me); setShowPast(false); await load() })}>+ Nouveau rendez-vous</button>
      </div>
      {error && <p className="error">{error}</p>}
      {skipped && (
        <p role="status" className="small">
          ✓ « {[skipped.a.client, skipped.a.subject].filter(Boolean).join(' · ')} » du {day(skipped.a.date)} sauté. Prochain : {day(skipped.to)}.{' '}
          <button type="button" className="link-accent" onClick={() => { save(skipped.a, { date: skipped.a.date }); setSkipped(null) }}>Annuler</button>
        </p>
      )}
      <datalist id="rdv-clients">{clients.map(c => <option key={c} value={c} />)}</datalist>
      <datalist id="rdv-places">{places.map(p => <option key={p} value={p} />)}</datalist>
      <div className="tasks-table-wrap">
        <table className="tasks-table">
          <thead><tr>
            {([['date', 'Date'], ['time', 'Heure'], ['repeat_weeks', 'Répétition'], ['client', 'Client'], ['place', 'Lieu'], ['subject', 'Objet'], ['team', 'Équipe'], ['notes', 'Notes']] as [AKey, string][])
              .map(([k, l]) => <SortTh key={k} label={l} k={k} sort={sort} onSort={changeSort} />)}
            <th /></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={9} className="muted center" style={{ padding: 32 }}>Aucun rendez-vous ici.</td></tr>}
            {rows.map(a => (
              <tr key={a.id} style={a.paused ? { opacity: 0.6 } : a.date === todayIso() ? { background: 'var(--control)' } : undefined}>
                <td>{a.paused ? <span className="small strong nowrap">En pause</span> : <DateCell value={a.date} onChange={v => { if (v) save(a, { date: v }) }} />}</td>
                <td><input type="time" className="cell-date" defaultValue={hhmm(a.time)} key={a.time ?? ''} onBlur={e => { if (e.target.value !== hhmm(a.time)) save(a, { time: e.target.value || null }) }} /></td>
                <td>
                  <select aria-label="Répétition" className={`cell-date ${a.repeat_weeks ? '' : 'muted'}`} value={a.repeat_weeks ?? ''} onChange={e => save(a, { repeat_weeks: Number(e.target.value) || null, date: a.date, ...(e.target.value ? {} : { paused: false }) })}>
                    <option value="">Une seule fois</option>
                    {repeatOptions(a.date).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </td>
                <td><EditText strong value={a.client} list="rdv-clients" onSave={v => save(a, { client: clients.find(c => c.toLowerCase() === v.toLowerCase()) ?? v })} /></td>
                <td><EditText value={a.place} list="rdv-places" onSave={v => save(a, { place: v })} /></td>
                <td><EditText value={a.subject} onSave={v => { if (v) save(a, { subject: v }) }} /></td>
                <td><TeamCell ids={a.member_ids} team={team} onChange={ids => { setItems(xs => xs.map(x => (x.id === a.id ? { ...x, member_ids: ids } : x))); guard(() => api.setAppointmentMembers(a.id, ids)) }} /></td>
                <td className="muted small"><EditText value={a.notes} onSave={v => save(a, { notes: v })} /></td>
                <td className="right nowrap">
                  {!showPast && !!a.repeat_weeks && (a.paused
                    ? <button className="btn btn-bordered btn-small" style={{ marginRight: 10 }} title="Remettre dans les rendez-vous à venir" onClick={() => save(a, { paused: false })}>▶ Reprendre</button>
                    : <>
                      <button className="link-muted tiny-11" style={{ marginRight: 10 }} title="Pas de rendez-vous cette fois : passe au suivant" onClick={() => { const to = skipDate(a); save(a, { date: to }); setSkipped({ a, to }) }}>Sauter</button>
                      <button className="link-muted tiny-11" style={{ marginRight: 10 }} title="Vacances… : en pause jusqu’à ce que tu le reprennes" onClick={() => save(a, { paused: true })}>Pause</button>
                    </>)}
                  {showPast
                    ? <button className="btn btn-bordered btn-small" style={{ marginRight: 10 }} title="Remettre dans À venir" onClick={() => save(a, { keep_upcoming: true })}>↺ À venir</button>
                    : a.keep_upcoming && a.date < todayIso() && <button className="link-muted tiny-11" style={{ marginRight: 10 }} onClick={() => save(a, { keep_upcoming: false })}>Classer passé</button>}
                  <DeleteCell onDelete={() => { setItems(xs => xs.filter(x => x.id !== a.id)); guard(() => api.deleteTodo('appointments', a.id)) }} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
