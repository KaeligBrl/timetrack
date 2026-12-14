import { useCallback, useEffect, useState } from 'react'
import * as api from '../lib/api'
import { useTodoLive } from '../lib/useTodoLive'
import { DONE, chipStyle, nextPrioValue, type Task } from '../lib/tasks'
import { PLACE_EMOJIS, placeText, type Appointment, type PlaceOpt } from '../lib/todo'

type Row = { id: string; label: string; color: string; locked?: boolean; used: number }

/** Gestion des listes de la liste des tâches : états, prios, clients. */
export default function TaskListsPage({ onBack }: { onBack: () => void }) {
  const [lists, setLists] = useState<api.TaskLists | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [places, setPlaces] = useState<PlaceOpt[]>([])
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [l, t, pl, a] = await Promise.all([api.getTaskLists(), api.listTasks(), api.listPlaces(), api.listAppointments()])
      setLists(l); setTasks(t); setPlaces(pl); setAppointments(a)
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }, [])
  useTodoLive(load)
  useEffect(() => { load() }, [load])

  async function run(table: api.TaskListTable, op: 'add' | 'update' | 'delete', id: string | null, data: Record<string, unknown> = {}) {
    try { await api.taskListOp(table, op, id, data); setError(null) } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
    load()
  }

  if (!lists) return <div className="page"><p className="muted">Chargement…</p></div>
  const count = (pred: (t: Task) => boolean) => tasks.filter(pred).length
  const statuses: Row[] = lists.statuses.map(s => ({ id: s.key, label: s.label, color: s.color, locked: s.key === DONE, used: count(t => t.status === s.key) }))
  const prios: Row[] = lists.prios.map(p => ({ id: String(p.value), label: p.label, color: p.color, used: count(t => t.priority === p.value) }))
  const clients: Row[] = lists.clients.map(c => ({ id: c.id, label: c.name, color: c.color ?? '#94a3b8', used: count(t => (t.client ?? '').toLowerCase() === c.name.toLowerCase()) }))

  return (
    <div className="page stack16" style={{ maxWidth: 760 }}>
      <div className="row gap12 align-center">
        <button className="link-muted" onClick={onBack}>← To Do</button>
        <h1>Réglages To Do</h1>
      </div>
      {error && <p className="error">{error}</p>}
      <Section title="États" rows={statuses} nameField="label"
        onAdd={label => run('task_statuses', 'add', null, { label, color: '#94a3b8', position: Math.max(0, ...lists.statuses.filter(s => s.key !== DONE).map(s => s.position)) + 1 })}
        onUpdate={(id, d) => run('task_statuses', 'update', id, d)} onDelete={id => run('task_statuses', 'delete', id)} />
      <Section title="Prios" hint="Triées de la plus urgente à la moins urgente." rows={prios} nameField="label"
        onAdd={label => run('task_priorities', 'add', null, { value: nextPrioValue(lists.prios), label, color: '#94a3b8' })}
        onUpdate={(id, d) => run('task_priorities', 'update', id, d)} onDelete={id => run('task_priorities', 'delete', id)} />
      <Section title="Clients" hint="Renommer un client renomme aussi ses tâches." rows={clients} nameField="name"
        onAdd={name => run('task_clients', 'add', null, { name })}
        onUpdate={(id, d) => run('task_clients', 'update', id, d)} onDelete={id => run('task_clients', 'delete', id)} />
      <PlacesSection places={places} appointments={appointments}
        onAdd={(emoji, label) => run('appointment_places', 'add', null, { emoji, label, position: Math.max(0, ...places.map(p => p.position)) + 1 })}
        onUpdate={(id, d) => run('appointment_places', 'update', id, d)} onDelete={id => run('appointment_places', 'delete', id)} />
    </div>
  )
}

function Section({ title, hint, rows, nameField, onAdd, onUpdate, onDelete }: {
  title: string; hint?: string; rows: Row[]; nameField: 'label' | 'name'
  onAdd: (name: string) => void; onUpdate: (id: string, d: Record<string, unknown>) => void; onDelete: (id: string) => void
}) {
  const [adding, setAdding] = useState('')
  const [confirm, setConfirm] = useState<string | null>(null)
  return (
    <section className="lists-section">
      <div className="lists-head"><h2>{title}</h2>{hint && <span className="muted tiny-11">{hint}</span>}</div>
      {rows.map(r => (
        <div key={r.id} className="lists-row">
          <input type="color" defaultValue={r.color} title="Couleur" onBlur={e => { if (e.target.value !== r.color) onUpdate(r.id, { color: e.target.value }) }} />
          <input className="input" style={{ flex: 1 }} defaultValue={r.label} key={r.label}
            onBlur={e => { const v = e.target.value.trim(); if (v && v !== r.label) onUpdate(r.id, { [nameField]: v }) }}
            onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
          <span className="lists-chip" style={chipStyle(r.color)}>{r.label}</span>
          <span className="muted tiny-11" style={{ width: 70, textAlign: 'right' }}>{r.used} tâche{r.used > 1 ? 's' : ''}</span>
          <span style={{ width: 70, textAlign: 'right' }} className="tiny-11">
            {r.locked ? <span className="muted" title="Sert à masquer les tâches finies">fixe</span>
              : confirm === r.id ? <><button className="link-accent text-red" onClick={() => { setConfirm(null); onDelete(r.id) }}>Oui</button> <button className="link-muted" onClick={() => setConfirm(null)}>Non</button></>
              : <button className="link-muted" disabled={r.used > 0} title={r.used > 0 ? 'Utilisé par des tâches : change-les d’abord' : 'Supprimer'} style={r.used > 0 ? { opacity: .4 } : undefined} onClick={() => setConfirm(r.id)}>Supprimer</button>}
          </span>
        </div>
      ))}
      <form className="lists-add" onSubmit={e => { e.preventDefault(); const v = adding.trim(); if (v) { onAdd(v); setAdding('') } }}>
        <input className="input" style={{ flex: 1 }} value={adding} onChange={e => setAdding(e.target.value)} placeholder={`Ajouter dans ${title.toLowerCase()}…`} />
        <button className="btn btn-accent" type="submit">+ Ajouter</button>
      </form>
    </section>
  )
}

function EmojiInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="rel">
      <button type="button" className="emoji-btn" title="Choisir l’emoji" onClick={() => setOpen(!open)}>{value || '＋'}</button>
      {open && (
        <div className="mention-menu emoji-menu" onMouseLeave={() => setOpen(false)}>
          <div className="emoji-grid">
            {PLACE_EMOJIS.map(e => <button key={e} type="button" onClick={() => { onChange(e); setOpen(false) }}>{e}</button>)}
          </div>
          <input className="input" placeholder="Autre (⌃⌘ Espace)" maxLength={8} style={{ marginTop: 6 }}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); const v = (e.target as HTMLInputElement).value.trim(); if (v) { onChange(v); setOpen(false) } } }} />
        </div>
      )}
    </div>
  )
}

function PlacesSection({ places, appointments, onAdd, onUpdate, onDelete }: {
  places: PlaceOpt[]; appointments: Appointment[]
  onAdd: (emoji: string, label: string) => void; onUpdate: (id: string, d: Record<string, unknown>) => void; onDelete: (id: string) => void
}) {
  const [emoji, setEmoji] = useState('📍')
  const [label, setLabel] = useState('')
  const [confirm, setConfirm] = useState<string | null>(null)
  const used = (p: PlaceOpt) => appointments.filter(a => a.place === placeText(p)).length
  return (
    <section className="lists-section">
      <div className="lists-head"><h2>Lieux des rendez-vous</h2><span className="muted tiny-11">Proposés dans la colonne Lieu. Changer l’emoji ou le nom met à jour les rendez-vous concernés.</span></div>
      {places.map(p => (
        <div key={p.id} className="lists-row">
          <EmojiInput value={p.emoji} onChange={v => { if (v !== p.emoji) onUpdate(p.id, { emoji: v }) }} />
          <input className="input" style={{ flex: 1 }} defaultValue={p.label} key={p.label}
            onBlur={e => { const v = e.target.value.trim(); if (v && v !== p.label) onUpdate(p.id, { label: v }) }}
            onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
          <span className="muted tiny-11" style={{ width: 70, textAlign: 'right' }}>{used(p)} rdv</span>
          <span style={{ width: 70, textAlign: 'right' }} className="tiny-11">
            {confirm === p.id
              ? <><button className="link-accent text-red" onClick={() => { setConfirm(null); onDelete(p.id) }}>Oui</button> <button className="link-muted" onClick={() => setConfirm(null)}>Non</button></>
              : <button className="link-muted" onClick={() => setConfirm(p.id)}>Supprimer</button>}
          </span>
        </div>
      ))}
      <form className="lists-add" onSubmit={e => { e.preventDefault(); const v = label.trim(); if (v) { onAdd(emoji, v); setLabel(''); setEmoji('📍') } }}>
        <EmojiInput value={emoji} onChange={setEmoji} />
        <input className="input" style={{ flex: 1 }} value={label} onChange={e => setLabel(e.target.value)} placeholder="Ajouter un lieu…" />
        <button className="btn btn-accent" type="submit">+ Ajouter</button>
      </form>
    </section>
  )
}
