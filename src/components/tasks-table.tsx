'use client'
import { PersonDot } from '@/components/avatars-context'
import { useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { chipStyle, personChipStyle, filterTasks, reorderPositions, nextSort, sortByColumn, type SortKey, type SortState, isOverdue, sortTasks, type PrioOpt, type StatusOpt, type Task, type TaskStatus } from '@/lib/tasks'
import type { Person } from '@/lib/tasks-data'
import { DateCell } from '@/components/date-cell'
import { useRowReorder } from '@/lib/useRowReorder'
import {
  createTaskAction, updateTaskAction, reorderTasksAction, setTaskMembersAction, deleteTaskAction,
} from '@/app/(app)/taches/actions'

const sel = 'h-7 rounded-md border-0 px-2 text-xs font-medium focus:ring-1 focus:ring-ring'
type Filter = { client: string | null; mine: boolean; status: TaskStatus | null; archived: boolean }

function fd(o: Record<string, string>) {
  const f = new FormData()
  for (const [k, v] of Object.entries(o)) f.set(k, v)
  return f
}

export function TasksTable({ tasks: initial, clients, statuses, prios, team, currentUserId, filter }: {
  tasks: Task[]; clients: string[]; statuses: StatusOpt[]; prios: PrioOpt[]; team: Person[]; currentUserId: string | null; filter: Filter
}) {
  const router = useRouter()
  const pathname = usePathname()
  const [tasks, setTasks] = useState(initial)
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ id: string; field: 'subject' | 'notes' } | null>(null)
  const [confirmDel, setConfirmDel] = useState<string | null>(null)
  const [teamOpen, setTeamOpen] = useState<string | null>(null)

  useEffect(() => setTasks(initial), [initial])
  useEffect(() => {
    const onFocus = () => router.refresh()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [router])

  const personById = useMemo(() => new Map(team.map((p) => [p.id, p])), [team])

  const [sort, setSort] = useState<SortState>(null)
  useEffect(() => { try { const v = localStorage.getItem('shebam_tasks_sort'); if (v) setSort(JSON.parse(v)) } catch { /* */ } }, [])
  const changeSort = (k: SortKey) => setSort((cur) => { const n = nextSort(cur, k); try { localStorage.setItem('shebam_tasks_sort', JSON.stringify(n)) } catch { /* */ } return n })
  const visible = sortByColumn(sortTasks(filterTasks(tasks, {
    memberId: filter.mine ? currentUserId : null, client: filter.client, status: filter.status, archived: filter.archived,
  })), sort, { statusOrder: statuses.map((x) => x.key), personName: (id) => personById.get(id)?.name ?? '' })

  const { drag, start: startDrag } = useRowReorder((dragId, targetId, after) => {
    const changes = reorderPositions(tasks, dragId, targetId, after)
    if (!changes.length) return
    const byId = new Map(changes.map((c) => [c.id, c.position]))
    setTasks((ts) => ts.map((t) => (byId.has(t.id) ? { ...t, position: byId.get(t.id)! } : t)))
    start(async () => {
      const r = await reorderTasksAction(changes)
      if (r.error) setError(r.error)
    })
  })

  function setParam(patch: Record<string, string | null>) {
    const p = new URLSearchParams(window.location.search)
    for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k) }
    const q = p.toString()
    router.push(q ? `${pathname}?${q}` : pathname)
  }

  function archive(t: Task, on: boolean) {
    update(t, 'archived_at', on ? new Date().toISOString() : '')
  }

  function patchLocal(id: string, patch: Partial<Task>) {
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)))
  }

  function update(t: Task, field: 'client' | 'subject' | 'status' | 'priority' | 'due_date' | 'notes' | 'position' | 'archived_at', value: string) {
    const patch: Partial<Task> = field === 'priority' ? { priority: Number(value) } : field === 'position' ? { position: Number(value) }
      : { [field]: value || null } as Partial<Task>
    patchLocal(t.id, patch)
    start(async () => {
      const r = await updateTaskAction(fd({ id: t.id, field, value }))
      setError(r.error ?? null)
    })
  }

  function toggleMember(t: Task, uid: string) {
    const ids = t.member_ids.includes(uid) ? t.member_ids.filter((x) => x !== uid) : [...t.member_ids, uid]
    patchLocal(t.id, { member_ids: ids })
    start(async () => { await setTaskMembersAction(fd({ id: t.id, member_ids: ids.join(',') })) })
  }

  function addTask() {
    start(async () => {
      const r = await createTaskAction(fd({ client: filter.client ?? '', member_id: filter.mine && currentUserId ? currentUserId : '' }))
      if (r.error) { setError(r.error); return }
      router.refresh()
      if (r.id) setEditing({ id: r.id, field: 'subject' })
    })
  }

  function remove(id: string) {
    setTasks((ts) => ts.filter((t) => t.id !== id))
    setConfirmDel(null)
    start(async () => { await deleteTaskAction(fd({ id })) })
  }

  const title = filter.mine ? 'Mes tâches' : filter.client ? filter.client : 'Toutes les tâches'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <span className="text-sm text-muted-foreground">{visible.length} tâche{visible.length > 1 ? 's' : ''}</span>
        <div className="ml-auto flex items-center gap-2">
          <a href="/taches/listes" className="flex h-9 items-center rounded-md border px-3 text-sm hover:bg-muted">⚙ Réglages</a>
          <button type="button" onClick={() => router.refresh()} title="Actualiser" className="h-9 rounded-md border px-3 text-sm hover:bg-muted">↻</button>
          <button type="button" onClick={addTask} disabled={pending} className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90">+ Nouvelle tâche</button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <div className="inline-flex rounded-md border p-0.5">
          <button type="button" onClick={() => setParam({ moi: null })} className={`rounded px-3 py-1 ${!filter.mine ? 'bg-muted font-medium' : ''}`}>Toutes</button>
          <button type="button" onClick={() => setParam({ moi: '1' })} className={`rounded px-3 py-1 ${filter.mine ? 'bg-muted font-medium' : ''}`}>Mes tâches</button>
        </div>
        <select value={filter.client ?? ''} onChange={(e) => setParam({ client: e.target.value || null })} className="h-8 rounded-md border bg-background px-2">
          <option value="">Tous les clients</option>
          {clients.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select value={filter.status ?? ''} onChange={(e) => setParam({ etat: e.target.value || null })} className="h-8 rounded-md border bg-background px-2">
          <option value="">Tous les états</option>
          {statuses.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-muted-foreground">
          <input type="checkbox" checked={filter.archived} onChange={(e) => setParam({ archives: e.target.checked ? '1' : null })} />
          Archivées
        </label>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <datalist id="task-clients">{clients.map((c) => <option key={c} value={c} />)}</datalist>
      {sort && (
        <div className="flex items-center gap-3 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
          <span>Trié par « {({ client: 'Client', subject: 'Sujet', team: 'Équipe', status: 'État', priority: 'Prio', due_date: 'Dead line', notes: 'Notes' } as Record<string, string>)[sort.key]} » {sort.dir === 'asc' ? '▲' : '▼'} — le déplacement des lignes est désactivé.</span>
          <button type="button" onClick={() => { setSort(null); try { localStorage.removeItem('shebam_tasks_sort') } catch { /* */ } }}
            className="rounded-md border border-amber-400 bg-white px-2 py-0.5 font-medium hover:bg-amber-100 dark:bg-transparent">↺ Revenir à l’ordre manuel</button>
        </div>
      )}
      <div className="overflow-x-auto rounded-lg border">
        <table className="mcards w-full min-w-[900px] text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="w-6" />
              <th className="px-3 py-2 font-medium"><SortHeader label="Client" k="client" sort={sort} onSort={changeSort} /></th>
              <th className="px-3 py-2 font-medium"><SortHeader label="Sujet" k="subject" sort={sort} onSort={changeSort} /></th>
              <th className="px-3 py-2 font-medium"><SortHeader label="Équipe" k="team" sort={sort} onSort={changeSort} /></th>
              <th className="px-3 py-2 font-medium"><SortHeader label="État" k="status" sort={sort} onSort={changeSort} /></th>
              <th className="px-3 py-2 font-medium"><SortHeader label="Prio" k="priority" sort={sort} onSort={changeSort} /></th>
              <th className="px-3 py-2 font-medium"><SortHeader label="Dead line" k="due_date" sort={sort} onSort={changeSort} /></th>
              <th className="px-3 py-2 font-medium"><SortHeader label="Notes" k="notes" sort={sort} onSort={changeSort} /></th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr><td colSpan={9} className="px-3 py-8 text-center text-muted-foreground">Aucune tâche ici.</td></tr>
            )}
            {visible.map((t) => (
              <tr key={t.id} data-row-id={t.id} onPointerDown={(e) => { if (!sort) startDrag(e, t.id) }}
                className={`border-b last:border-0 ${t.status === 'done' ? 'opacity-60' : ''} ${drag?.id === t.id ? 'bg-muted opacity-50' : ''} ${drag && drag.overId === t.id && drag.id !== t.id ? (drag.after ? 'shadow-[inset_0_-3px_0_hsl(var(--primary))]' : 'shadow-[inset_0_3px_0_hsl(var(--primary))]') : ''}`}>
                <td data-m="hide" className="pl-2">
                  {sort ? <span title="Tri par colonne actif : clique à nouveau sur l’en-tête pour revenir à l’ordre manuel" className="px-1 text-muted-foreground/30">⋮⋮</span> : <span data-drag-handle title="Maintenir et glisser pour déplacer la ligne" className="cursor-grab select-none px-1 text-muted-foreground hover:text-foreground">⋮⋮</span>}
                </td>
                <td data-label="Client" className="px-3 py-1.5">
                  <input list="task-clients" defaultValue={t.client ?? ''} key={t.client ?? ''} placeholder="—"
                    onBlur={(e) => { const raw = e.target.value.trim(); const v = clients.find((c) => c.toLowerCase() === raw.toLowerCase()) ?? raw; if (v !== (t.client ?? '')) update(t, 'client', v) }}
                    onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
                    className="h-7 w-[150px] rounded-md bg-muted px-2 text-xs font-medium focus:ring-1 focus:ring-ring" />
                </td>
                <td data-label="Sujet" data-m="wide" className="px-3 py-1.5">
                  {editing?.id === t.id && editing.field === 'subject'
                    ? <InlineText initial={t.subject} onDone={(v) => { setEditing(null); if (v && v !== t.subject) update(t, 'subject', v) }} />
                    : <button type="button" onClick={() => setEditing({ id: t.id, field: 'subject' })} className="w-full text-left hover:underline">{t.subject}</button>}
                </td>
                <td data-label="Équipe" className="relative px-3 py-1.5">
                  <button type="button" onClick={() => setTeamOpen(teamOpen === t.id ? null : t.id)} className="flex min-h-7 flex-wrap items-center gap-1 text-left">
                    {t.member_ids.length === 0 && <span className="text-xs text-muted-foreground">+ Ajouter</span>}
                    {t.member_ids.map((id) => {
                      const p = personById.get(id)
                      return <span key={id} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs" style={personChipStyle(p?.color)}>
                        <PersonDot id={id} name={p?.name} color={p?.color} />{p?.name.split(' ')[0] ?? '?'}
                      </span>
                    })}
                  </button>
                  {teamOpen === t.id && (
                    <div className="absolute left-2 top-full z-30 mt-1 min-w-[200px] rounded-md border bg-popover p-1 shadow-lg" onMouseLeave={() => setTeamOpen(null)}>
                      {team.map((p) => (
                        <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted">
                          <input type="checkbox" checked={t.member_ids.includes(p.id)} onChange={() => toggleMember(t, p.id)} />
                          <PersonDot id={p.id} name={p.name} color={p.color} size={20} />{p.name}
                        </label>
                      ))}
                    </div>
                  )}
                </td>
                <td data-label="État" className="px-3 py-1.5">
                  <select value={t.status} onChange={(e) => update(t, 'status', e.target.value)} className={sel} style={chipStyle(statuses.find((s) => s.key === t.status)?.color)}>
                    {statuses.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                  </select>
                </td>
                <td data-label="Prio" className="px-3 py-1.5">
                  <select value={t.priority} onChange={(e) => update(t, 'priority', e.target.value)} className={sel} style={chipStyle(prios.find((p) => p.value === t.priority)?.color)}>
                    {prios.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </select>
                </td>
                <td data-label="Dead line" className="px-3 py-1.5">
                  <DateCell value={t.due_date} danger={isOverdue(t)} onChange={(v) => update(t, 'due_date', v)} />
                </td>
                <td data-label="Notes" data-m="wide" className="px-3 py-1.5 text-muted-foreground">
                  {editing?.id === t.id && editing.field === 'notes'
                    ? <InlineText initial={t.notes ?? ''} onDone={(v) => { setEditing(null); if (v !== (t.notes ?? '')) update(t, 'notes', v) }} />
                    : <button type="button" onClick={() => setEditing({ id: t.id, field: 'notes' })} className="w-full min-h-7 text-left text-xs hover:underline">{t.notes || <span className="opacity-40">—</span>}</button>}
                </td>
                <td data-m="corner" className="px-2 py-1.5 text-right">
                  <span className="inline-flex items-center gap-3">
                  {t.archived_at
                    ? <button type="button" onClick={() => archive(t, false)} className="whitespace-nowrap text-xs text-muted-foreground hover:text-foreground hover:underline">↺ Désarchiver</button>
                    : t.status === 'done' && <button type="button" title="Archiver : la tâche quitte la liste (retrouvable avec le filtre Archivées)" onClick={() => archive(t, true)} className="whitespace-nowrap rounded border px-1.5 py-0.5 text-xs hover:bg-muted">Archiver</button>}
                  {confirmDel === t.id ? (
                    <span className="flex items-center gap-2 whitespace-nowrap text-xs">
                      <span className="text-destructive">Supprimer ?</span>
                      <button type="button" className="font-medium text-destructive hover:underline" onClick={() => remove(t.id)}>Oui</button>
                      <button type="button" className="text-muted-foreground hover:underline" onClick={() => setConfirmDel(null)}>Non</button>
                    </span>
                  ) : (
                    <button type="button" title="Supprimer" onClick={() => setConfirmDel(t.id)} className="text-muted-foreground hover:text-destructive">✕</button>
                  )}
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

function InlineText({ initial, onDone }: { initial: string; onDone: (v: string) => void }) {
  const [v, setV] = useState(initial)
  const done = useRef(false)
  const finish = (val: string) => { if (done.current) return; done.current = true; onDone(val.trim()) }
  return (
    <input autoFocus value={v} onChange={(e) => setV(e.target.value)} className="h-7 w-full rounded-md border bg-transparent px-2 text-sm"
      onBlur={() => finish(v)}
      onKeyDown={(e) => { if (e.key === 'Enter') finish(v); if (e.key === 'Escape') finish(initial) }} />
  )
}

function SortHeader({ label, k, sort, onSort }: { label: string; k: SortKey; sort: SortState; onSort: (k: SortKey) => void }) {
  const on = sort?.key === k
  return (
    <button type="button" onClick={() => onSort(k)} title="Trier (re-cliquer pour inverser, puis revenir à l’ordre manuel)"
      className={`inline-flex items-center gap-1 hover:text-foreground ${on ? 'text-foreground' : ''}`}>
      {label}<span className={on ? '' : 'opacity-30'}>{on ? (sort!.dir === 'asc' ? '▲' : '▼') : '↕'}</span>
    </button>
  )
}
