import { useCallback, useEffect, useState } from 'react'
import * as api from '../lib/api'
import { useTodoLive } from '../lib/useTodoLive'
import { DONE, chipStyle, nextPrioValue, type Task } from '../lib/tasks'

type Row = { id: string; label: string; color: string; locked?: boolean; used: number }

/** Gestion des listes de la liste des tâches : états, prios, clients. */
export default function TaskListsPage({ onBack }: { onBack: () => void }) {
  const [lists, setLists] = useState<api.TaskLists | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    try {
      const [l, t] = await Promise.all([api.getTaskLists(), api.listTasks()])
      setLists(l); setTasks(t)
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
