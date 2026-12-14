import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PersonDot } from '../components/ui'
import * as api from '../lib/api'
import { useTodoLive } from '../lib/useTodoLive'
import DateCell from '../components/DateCell'
import { useRowReorder } from '../lib/useRowReorder'
import { chipStyle, personChipStyle, clientNames, reorderPositions, nextSort, sortByColumn, type SortKey, type SortState, DEFAULT_PRIOS, DEFAULT_STATUSES, filterTasks, isOverdue, sortTasks, type Task, type TaskStatus } from '../lib/tasks'

type Field = 'position' | 'client' | 'subject' | 'status' | 'priority' | 'due_date' | 'notes' | 'archived_at'

/** Liste des tâches de l'équipe (module séparé du timer). */
export default function TasksPage({ memberId = null, clientId = null, onChanged, onOpenLists }: {
  memberId?: string | null; clientId?: string | null; onChanged?: () => void; onOpenLists?: () => void
}) {
  const [tasks, setTasks] = useState<Task[]>([])
  const [team, setTeam] = useState<api.TaskPerson[]>([])
  const [me, setMe] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [mine, setMine] = useState(!!memberId)
  const [client, setClient] = useState<string | null>(clientId)
  const [status, setStatus] = useState<TaskStatus | null>(null)
  const [archived, setArchived] = useState(false)
  const [editing, setEditing] = useState<{ id: string; field: 'subject' | 'notes' } | null>(null)
  const [teamOpen, setTeamOpen] = useState<string | null>(null)
  const [confirmDel, setConfirmDel] = useState<string | null>(null)
  const [lists, setLists] = useState<api.TaskLists>({ statuses: DEFAULT_STATUSES, prios: DEFAULT_PRIOS, clients: [] })

  useEffect(() => { setMine(!!memberId) }, [memberId])
  useEffect(() => { setClient(clientId) }, [clientId])

  const load = useCallback(async () => {
    try {
      const [t, p, uid, l] = await Promise.all([api.listTasks(), api.listTeam(), api.getUserId(), api.getTaskLists()])
      setTasks(t); setLists(l); setTeam(p); setMe(uid); setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [])
  useTodoLive(load)

  useEffect(() => {
    load()
    const onFocus = () => load()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [load])

  const clients = useMemo(() => [...new Set([...lists.clients.map(c => c.name), ...clientNames(tasks)])].sort((a, b) => a.localeCompare(b, 'fr')), [tasks, lists])
  const personById = useMemo(() => new Map(team.map(p => [p.id, p])), [team])
  const [sort, setSort] = useState<SortState>(() => { try { const v = localStorage.getItem('shebam_tasks_sort'); return v ? JSON.parse(v) : null } catch { return null } })
  const changeSort = (k: SortKey) => setSort(cur => { const n = nextSort(cur, k); try { localStorage.setItem('shebam_tasks_sort', JSON.stringify(n)) } catch { /* */ } return n })
  const visible = sortByColumn(sortTasks(filterTasks(tasks, { memberId: mine ? me : null, client, status, archived })), sort, { statusOrder: lists.statuses.map(x => x.key), personName: id => personById.get(id)?.name ?? '' })
  const { drag, start: startDrag } = useRowReorder((dragId, targetId, after) => {
    const changes = reorderPositions(tasks, dragId, targetId, after)
    if (!changes.length) return
    const byId = new Map(changes.map(c => [c.id, c.position]))
    setTasks(ts => ts.map(t => (byId.has(t.id) ? { ...t, position: byId.get(t.id)! } : t)))
    guard(async () => { await Promise.all(changes.map(c => api.updateTask(c.id, { position: c.position }))) })
  })

  async function guard(fn: () => Promise<void>) {
    try { await fn(); onChanged?.() } catch (e) { setError(e instanceof Error ? e.message : String(e)); load() }
  }

  function update(t: Task, field: Field, value: string) {
    const v = field === 'priority' || field === 'position' ? Number(value) : (value || null)
    if (field === 'subject' && !value) return
    setTasks(ts => ts.map(x => (x.id === t.id ? { ...x, [field]: v } : x)))
    guard(() => api.updateTask(t.id, { [field]: v } as Partial<Task>))
  }

  function toggleMember(t: Task, uid: string) {
    const ids = t.member_ids.includes(uid) ? t.member_ids.filter(x => x !== uid) : [...t.member_ids, uid]
    setTasks(ts => ts.map(x => (x.id === t.id ? { ...x, member_ids: ids } : x)))
    guard(() => api.setTaskMembers(t.id, ids))
  }

  async function addTask() {
    await guard(async () => {
      const id = await api.createTask({ client, member_ids: mine && me ? [me] : [] })
      await load()
      setEditing({ id, field: 'subject' })
    })
  }

  function remove(id: string) {
    setConfirmDel(null)
    setTasks(ts => ts.filter(t => t.id !== id))
    guard(() => api.deleteTask(id))
  }

  const title = mine ? 'Mes tâches' : client ? client : 'Toutes les tâches'

  return (
    <div className="page stack16">
      <div className="row gap12 align-center">
        <h1>{title}</h1>
        <span className="muted small">{visible.length} tâche{visible.length > 1 ? 's' : ''}</span>
        <div className="spacer" />
        {onOpenLists && <button className="btn btn-grey btn-small" onClick={onOpenLists}>⚙ Réglages</button>}
        <button className="btn btn-grey btn-small" title="Actualiser" onClick={load}>↻</button>
        <button className="btn btn-accent" onClick={addTask}>+ Nouvelle tâche</button>
      </div>

      <div className="row gap8 align-center tasks-filters">
        <div className="segmented segmented-wide">
          <button className={!mine ? 'on' : ''} onClick={() => setMine(false)}>Toutes</button>
          <button className={mine ? 'on' : ''} onClick={() => setMine(true)}>Mes tâches</button>
        </div>
        <select className="input" style={{ width: 'auto' }} value={client ?? ''} onChange={e => setClient(e.target.value || null)}>
          <option value="">Tous les clients</option>
          {clients.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <select className="input" style={{ width: 'auto' }} value={status ?? ''} onChange={e => setStatus((e.target.value || null) as TaskStatus | null)}>
          <option value="">Tous les états</option>
          {lists.statuses.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
        <label className="row gap6 align-center muted small"><input type="checkbox" checked={archived} onChange={e => setArchived(e.target.checked)} /> 📦 Archivées</label>
      </div>

      {error && <p className="error">{error}</p>}

      <datalist id="task-clients">{clients.map(c => <option key={c} value={c} />)}</datalist>
      {sort && (
        <div className="sort-banner">
          <span>Trié par « {({ client: 'Client', subject: 'Sujet', team: 'Équipe', status: 'État', priority: 'Prio', due_date: 'Dead line', notes: 'Notes' } as Record<string, string>)[sort.key]} » {sort.dir === 'asc' ? '▲' : '▼'} — le déplacement des lignes est désactivé.</span>
          <button onClick={() => { setSort(null); try { localStorage.removeItem('shebam_tasks_sort') } catch { /* */ } }}>↺ Revenir à l’ordre manuel</button>
        </div>
      )}
      <div className="tasks-table-wrap">
        <table className="tasks-table">
          <thead>
            <tr><th style={{ width: 22 }} /><th><SortHeader label="Client" k="client" sort={sort} onSort={changeSort} /></th><th><SortHeader label="Sujet" k="subject" sort={sort} onSort={changeSort} /></th><th><SortHeader label="Équipe" k="team" sort={sort} onSort={changeSort} /></th><th><SortHeader label="État" k="status" sort={sort} onSort={changeSort} /></th><th><SortHeader label="Prio" k="priority" sort={sort} onSort={changeSort} /></th><th><SortHeader label="Dead line" k="due_date" sort={sort} onSort={changeSort} /></th><th><SortHeader label="Notes" k="notes" sort={sort} onSort={changeSort} /></th><th /></tr>
          </thead>
          <tbody>
            {!loading && visible.length === 0 && <tr><td colSpan={9} className="muted center" style={{ padding: 32 }}>Aucune tâche ici.</td></tr>}
            {visible.map(t => (
              <tr key={t.id} data-row-id={t.id} onPointerDown={e => { if (!sort) startDrag(e, t.id) }}
                className={[t.status === 'done' ? 'done' : '', drag?.id === t.id ? 'dragging' : '', drag && drag.overId === t.id && drag.id !== t.id ? (drag.after ? 'drop-after' : 'drop-over') : ''].join(' ')}>
                <td>
                  {sort ? <span className="drag-handle" style={{ opacity: 0.25, cursor: 'default' }} title="Tri par colonne actif : clique à nouveau sur l’en-tête pour revenir à l’ordre manuel">⋮⋮</span> : <span className="drag-handle" data-drag-handle title="Maintenir et glisser pour déplacer la ligne">⋮⋮</span>}
                </td>
                <td>
                  <input className="cell-input input" list="task-clients" style={{ width: 150 }} key={t.client ?? ''} defaultValue={t.client ?? ''} placeholder="—"
                    onBlur={e => { const raw = e.target.value.trim(); const v = clients.find(c => c.toLowerCase() === raw.toLowerCase()) ?? raw; if (v !== (t.client ?? '')) update(t, 'client', v) }}
                    onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }} />
                </td>
                <td>
                  {editing?.id === t.id && editing.field === 'subject'
                    ? <InlineText initial={t.subject} onDone={v => { setEditing(null); if (v && v !== t.subject) update(t, 'subject', v) }} />
                    : <button className="cell-text" onClick={() => setEditing({ id: t.id, field: 'subject' })}>{t.subject}</button>}
                </td>
                <td className="rel">
                  <button className="cell-team" onClick={() => setTeamOpen(teamOpen === t.id ? null : t.id)}>
                    {t.member_ids.length === 0 && <span className="muted tiny-11">+ Ajouter</span>}
                    {t.member_ids.map(id => {
                      const p = personById.get(id)
                      return <span key={id} className="team-chip" style={personChipStyle(p?.color)}><PersonDot id={id} name={p?.name} color={p?.color} />{p?.name.split(' ')[0] ?? '?'}</span>
                    })}
                  </button>
                  {teamOpen === t.id && (
                    <div className="mention-menu" onMouseLeave={() => setTeamOpen(null)}>
                      {team.map(p => (
                        <label key={p.id} className="mention-item">
                          <input type="checkbox" checked={t.member_ids.includes(p.id)} onChange={() => toggleMember(t, p.id)} />
                          <PersonDot id={p.id} name={p.name} color={p.color} size={20} /> {p.name}
                        </label>
                      ))}
                    </div>
                  )}
                </td>
                <td>
                  <select className="cell-select" style={chipStyle(lists.statuses.find(s => s.key === t.status)?.color)} value={t.status} onChange={e => update(t, 'status', e.target.value)}>
                    {lists.statuses.map(s => <option key={s.key} value={s.key}>{s.label}</option>)}
                  </select>
                </td>
                <td>
                  <select className="cell-select" style={chipStyle(lists.prios.find(p => p.value === t.priority)?.color)} value={t.priority} onChange={e => update(t, 'priority', e.target.value)}>
                    {lists.prios.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </select>
                </td>
                <td>
                  <DateCell value={t.due_date} danger={isOverdue(t)} onChange={v => update(t, 'due_date', v)} />
                </td>
                <td>
                  {editing?.id === t.id && editing.field === 'notes'
                    ? <InlineText initial={t.notes ?? ''} onDone={v => { setEditing(null); if (v !== (t.notes ?? '')) update(t, 'notes', v) }} />
                    : <button className="cell-text muted small" onClick={() => setEditing({ id: t.id, field: 'notes' })}>{t.notes || <span style={{ opacity: 0.4 }}>—</span>}</button>}
                </td>
                <td className="right nowrap">
                  {t.archived_at
                    ? <button className="link-muted tiny-11" style={{ marginRight: 10 }} onClick={() => update(t, 'archived_at', '')}>↺ Désarchiver</button>
                    : t.status === 'done' && <button className="btn btn-bordered btn-small" style={{ marginRight: 10 }} title="Archiver : la tâche quitte la liste (retrouvable avec le filtre Archivées)" onClick={() => update(t, 'archived_at', new Date().toISOString())}>📦 Archiver</button>}
                  {confirmDel === t.id
                    ? <span className="row gap6 tiny-11"><span className="text-red">Supprimer ?</span><button className="link-accent" onClick={() => remove(t.id)}>Oui</button><button className="link-muted" onClick={() => setConfirmDel(null)}>Non</button></span>
                    : <button className="icon-btn muted" title="Supprimer" onClick={() => setConfirmDel(t.id)}>✕</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function InlineText({ initial, onDone, placeholder }: { initial: string; onDone: (v: string) => void; placeholder?: string }) {
  const [v, setV] = useState(initial)
  const done = useRef(false)
  const finish = (val: string) => { if (done.current) return; done.current = true; onDone(val.trim()) }
  return (
    <input className="input cell-input" autoFocus placeholder={placeholder} value={v} onChange={e => setV(e.target.value)}
      onBlur={() => finish(v)}
      onKeyDown={e => { if (e.key === 'Enter') finish(v); if (e.key === 'Escape') finish(initial) }} />
  )
}

function SortHeader({ label, k, sort, onSort }: { label: string; k: SortKey; sort: SortState; onSort: (k: SortKey) => void }) {
  const on = sort?.key === k
  return (
    <button className="th-sort" style={on ? { color: 'var(--text)' } : undefined} onClick={() => onSort(k)} title="Trier (re-cliquer pour inverser, puis revenir à l’ordre manuel)">
      {label} <span style={{ opacity: on ? 1 : 0.3 }}>{on ? (sort!.dir === 'asc' ? '▲' : '▼') : '↕'}</span>
    </button>
  )
}
