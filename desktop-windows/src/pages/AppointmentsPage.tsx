import { useCallback, useEffect, useState } from 'react'
import * as api from '../lib/api'
import { useTodoLive } from '../lib/useTodoLive'
import { todayIso } from '../lib/tasks'
import { PLACE_SUGGESTIONS, hhmm, splitAppointments, type Appointment } from '../lib/todo'
import DateCell from '../components/DateCell'
import { DeleteCell, EditText, TeamCell } from '../components/TodoCells'

export default function AppointmentsPage() {
  const [items, setItems] = useState<Appointment[]>([])
  const [team, setTeam] = useState<api.TaskPerson[]>([])
  const [clients, setClients] = useState<string[]>([])
  const [me, setMe] = useState<string | null>(null)
  const [showPast, setShowPast] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [a, p, l, uid] = await Promise.all([api.listAppointments(), api.listTeam(), api.getTaskLists(), api.getUserId()])
      setItems(a); setTeam(p); setClients(l.clients.map(c => c.name)); setMe(uid); setError(null)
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
  const rows = showPast ? past : upcoming

  return (
    <div className="page stack16">
      <div className="row gap12 align-center">
        <h1>Rendez-vous</h1>
        <div className="segmented segmented-wide">
          <button className={!showPast ? 'on' : ''} onClick={() => setShowPast(false)}>À venir ({upcoming.length})</button>
          <button className={showPast ? 'on' : ''} onClick={() => setShowPast(true)}>Passés ({past.length})</button>
        </div>
        <div className="spacer" />
        <button className="btn btn-grey btn-small" title="Actualiser" onClick={load}>↻</button>
        <button className="btn btn-accent" onClick={() => guard(async () => { await api.addTodo('appointments', { date: todayIso(), subject: 'Rendez-vous' }, me); setShowPast(false); await load() })}>+ Nouveau rendez-vous</button>
      </div>
      {error && <p className="error">{error}</p>}
      <datalist id="rdv-clients">{clients.map(c => <option key={c} value={c} />)}</datalist>
      <datalist id="rdv-places">{PLACE_SUGGESTIONS.map(p => <option key={p} value={p} />)}</datalist>
      <div className="tasks-table-wrap">
        <table className="tasks-table">
          <thead><tr><th>Date</th><th>Heure</th><th>Client</th><th>Lieu</th><th>Objet</th><th>Équipe</th><th>Notes</th><th /></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={8} className="muted center" style={{ padding: 32 }}>Aucun rendez-vous ici.</td></tr>}
            {rows.map(a => (
              <tr key={a.id} style={a.date === todayIso() ? { background: 'var(--control)' } : undefined}>
                <td><DateCell value={a.date} onChange={v => { if (v) save(a, { date: v }) }} /></td>
                <td><input type="time" className="cell-date" defaultValue={hhmm(a.time)} key={a.time ?? ''} onBlur={e => { if (e.target.value !== hhmm(a.time)) save(a, { time: e.target.value || null }) }} /></td>
                <td><EditText strong value={a.client} list="rdv-clients" onSave={v => save(a, { client: clients.find(c => c.toLowerCase() === v.toLowerCase()) ?? v })} /></td>
                <td><EditText value={a.place} list="rdv-places" onSave={v => save(a, { place: v })} /></td>
                <td><EditText value={a.subject} onSave={v => { if (v) save(a, { subject: v }) }} /></td>
                <td><TeamCell ids={a.member_ids} team={team} onChange={ids => { setItems(xs => xs.map(x => (x.id === a.id ? { ...x, member_ids: ids } : x))); guard(() => api.setAppointmentMembers(a.id, ids)) }} /></td>
                <td className="muted small"><EditText value={a.notes} onSave={v => save(a, { notes: v })} /></td>
                <td className="right nowrap"><DeleteCell onDelete={() => { setItems(xs => xs.filter(x => x.id !== a.id)); guard(() => api.deleteTodo('appointments', a.id)) }} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
