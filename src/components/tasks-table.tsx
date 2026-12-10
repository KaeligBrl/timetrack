'use client'
import { useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { STATUS_LABEL, STATUS_ORDER, STATUS_TONE, filterTasks, isOverdue, sortTasks, type Task, type TaskStatus } from '@/lib/tasks'
import type { ClientLite, Person } from '@/lib/tasks-data'
import {
  createTaskAction, updateTaskAction, setTaskMembersAction, deleteTaskAction, createClientForTasksAction,
} from '@/app/(app)/taches/actions'

const TONE: Record<string, string> = {
  grey: 'bg-muted text-foreground',
  yellow: 'bg-yellow-100 text-yellow-900 dark:bg-yellow-900/40 dark:text-yellow-100',
  orange: 'bg-orange-100 text-orange-900 dark:bg-orange-900/40 dark:text-orange-100',
  green: 'bg-green-100 text-green-900 dark:bg-green-900/40 dark:text-green-100',
}
const PRIO_TONE: Record<number, string> = {
  1: 'bg-red-100 text-red-900 dark:bg-red-900/40 dark:text-red-100',
  2: 'bg-orange-100 text-orange-900 dark:bg-orange-900/40 dark:text-orange-100',
  3: 'bg-muted text-foreground',
}
const sel = 'h-7 rounded-md border-0 px-2 text-xs font-medium focus:ring-1 focus:ring-ring'
const NEW_CLIENT = '__new__'

type Filter = { clientId: string | null; mine: boolean; status: TaskStatus | null; showDone: boolean }

function fd(o: Record<string, string>) {
  const f = new FormData()
  for (const [k, v] of Object.entries(o)) f.set(k, v)
  return f
}

export function TasksTable({ tasks: initial, clients: initialClients, team, currentUserId, filter }: {
  tasks: Task[]; clients: ClientLite[]; team: Person[]; currentUserId: string | null; filter: Filter
}) {
  const router = useRouter()
  const pathname = usePathname()
  const [tasks, setTasks] = useState(initial)
  const [clients, setClients] = useState(initialClients)
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [editing, setEditing] = useState<{ id: string; field: 'subject' | 'notes' } | null>(null)
  const [confirmDel, setConfirmDel] = useState<string | null>(null)
  const [teamOpen, setTeamOpen] = useState<string | null>(null)

  useEffect(() => setTasks(initial), [initial])
  useEffect(() => setClients(initialClients), [initialClients])
  useEffect(() => {
    const onFocus = () => router.refresh()
    window.addEventListener('focus', onFocus)
    return () => window.removeEventListener('focus', onFocus)
  }, [router])

  const clientById = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients])
  const personById = useMemo(() => new Map(team.map((p) => [p.id, p])), [team])

  const visible = sortTasks(filterTasks(tasks, {
    memberId: filter.mine ? currentUserId : null, clientId: filter.clientId, status: filter.status, showDone: filter.showDone,
  }))

  function setParam(patch: Record<string, string | null>) {
    const p = new URLSearchParams(window.location.search)
    for (const [k, v] of Object.entries(patch)) { if (v) p.set(k, v); else p.delete(k) }
    const q = p.toString()
    router.push(q ? `${pathname}?${q}` : pathname)
  }

  function patchLocal(id: string, patch: Partial<Task>) {
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, ...patch } : t)))
  }

  function update(t: Task, field: 'client_id' | 'subject' | 'status' | 'priority' | 'due_date' | 'notes', value: string) {
    const patch: Partial<Task> = field === 'priority' ? { priority: Number(value) as 1 | 2 | 3 }
      : { [field]: value || null } as Partial<Task>
    patchLocal(t.id, patch)
    start(async () => {
      const r = await updateTaskAction(fd({ id: t.id, field, value }))
      setError(r.error ?? null)
    })
  }

  async function pickClient(t: Task, value: string) {
    if (value !== NEW_CLIENT) return update(t, 'client_id', value)
    const name = window.prompt('Nom du nouveau client')?.trim()
    if (!name) return
    const r = await createClientForTasksAction(fd({ name }))
    if (r.error || !r.id) { setError(r.error ?? 'Erreur'); return }
    if (!clientById.has(r.id)) setClients((cs) => [...cs, { id: r.id!, name, color: null }].sort((a, b) => a.name.localeCompare(b.name, 'fr')))
    update(t, 'client_id', r.id)
  }

  function toggleMember(t: Task, uid: string) {
    const ids = t.member_ids.includes(uid) ? t.member_ids.filter((x) => x !== uid) : [...t.member_ids, uid]
    patchLocal(t.id, { member_ids: ids })
    start(async () => { await setTaskMembersAction(fd({ id: t.id, member_ids: ids.join(',') })) })
  }

  function addTask() {
    start(async () => {
      const r = await createTaskAction(fd({ client_id: filter.clientId ?? '', member_id: filter.mine && currentUserId ? currentUserId : '' }))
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

  const title = filter.mine ? 'Mes tâches' : filter.clientId ? (clientById.get(filter.clientId)?.name ?? 'Client') : 'Toutes les tâches'

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <span className="text-sm text-muted-foreground">{visible.length} tâche{visible.length > 1 ? 's' : ''}</span>
        <div className="ml-auto flex items-center gap-2">
          <button type="button" onClick={() => router.refresh()} title="Actualiser" className="h-9 rounded-md border px-3 text-sm hover:bg-muted">↻</button>
          <button type="button" onClick={addTask} disabled={pending} className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90">+ Nouvelle tâche</button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <div className="inline-flex rounded-md border p-0.5">
          <button type="button" onClick={() => setParam({ moi: null })} className={`rounded px-3 py-1 ${!filter.mine ? 'bg-muted font-medium' : ''}`}>Toutes</button>
          <button type="button" onClick={() => setParam({ moi: '1' })} className={`rounded px-3 py-1 ${filter.mine ? 'bg-muted font-medium' : ''}`}>Mes tâches</button>
        </div>
        <select value={filter.clientId ?? ''} onChange={(e) => setParam({ client: e.target.value || null })} className="h-8 rounded-md border bg-background px-2">
          <option value="">Tous les clients</option>
          {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <select value={filter.status ?? ''} onChange={(e) => setParam({ etat: e.target.value || null })} className="h-8 rounded-md border bg-background px-2">
          <option value="">Tous les états</option>
          {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
        </select>
        <label className="flex items-center gap-1.5 text-muted-foreground">
          <input type="checkbox" checked={filter.showDone} onChange={(e) => setParam({ terminees: e.target.checked ? '1' : null })} />
          Afficher les terminées
        </label>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Client</th>
              <th className="px-3 py-2 font-medium">Sujet</th>
              <th className="px-3 py-2 font-medium">Équipe</th>
              <th className="px-3 py-2 font-medium">État</th>
              <th className="px-3 py-2 font-medium">Prio</th>
              <th className="px-3 py-2 font-medium">Dead line</th>
              <th className="px-3 py-2 font-medium">Notes</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {visible.length === 0 && (
              <tr><td colSpan={8} className="px-3 py-8 text-center text-muted-foreground">Aucune tâche ici.</td></tr>
            )}
            {visible.map((t) => (
              <tr key={t.id} className={`border-b last:border-0 ${t.status === 'done' ? 'opacity-60' : ''}`}>
                <td className="px-3 py-1.5">
                  <select value={t.client_id ?? ''} onChange={(e) => pickClient(t, e.target.value)} className={`${sel} max-w-[160px] bg-muted`}>
                    <option value="">—</option>
                    {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    <option value={NEW_CLIENT}>+ Nouveau client…</option>
                  </select>
                </td>
                <td className="px-3 py-1.5">
                  {editing?.id === t.id && editing.field === 'subject'
                    ? <InlineText initial={t.subject} onDone={(v) => { setEditing(null); if (v && v !== t.subject) update(t, 'subject', v) }} />
                    : <button type="button" onClick={() => setEditing({ id: t.id, field: 'subject' })} className="w-full text-left hover:underline">{t.subject}</button>}
                </td>
                <td className="relative px-3 py-1.5">
                  <button type="button" onClick={() => setTeamOpen(teamOpen === t.id ? null : t.id)} className="flex min-h-7 flex-wrap items-center gap-1 text-left">
                    {t.member_ids.length === 0 && <span className="text-xs text-muted-foreground">+ Ajouter</span>}
                    {t.member_ids.map((id) => {
                      const p = personById.get(id)
                      return <span key={id} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs">
                        <span className="h-2 w-2 rounded-full" style={{ background: p?.color ?? '#94a3b8' }} />{p?.name.split(' ')[0] ?? '?'}
                      </span>
                    })}
                  </button>
                  {teamOpen === t.id && (
                    <div className="absolute left-2 top-full z-30 mt-1 min-w-[200px] rounded-md border bg-popover p-1 shadow-lg" onMouseLeave={() => setTeamOpen(null)}>
                      {team.map((p) => (
                        <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted">
                          <input type="checkbox" checked={t.member_ids.includes(p.id)} onChange={() => toggleMember(t, p.id)} />
                          <span className="h-2 w-2 rounded-full" style={{ background: p.color ?? '#94a3b8' }} />{p.name}
                        </label>
                      ))}
                    </div>
                  )}
                </td>
                <td className="px-3 py-1.5">
                  <select value={t.status} onChange={(e) => update(t, 'status', e.target.value)} className={`${sel} ${TONE[STATUS_TONE[t.status]]}`}>
                    {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                  </select>
                </td>
                <td className="px-3 py-1.5">
                  <select value={t.priority} onChange={(e) => update(t, 'priority', e.target.value)} className={`${sel} ${PRIO_TONE[t.priority]}`}>
                    {[1, 2, 3].map((p) => <option key={p} value={p}>P{p}</option>)}
                  </select>
                </td>
                <td className="px-3 py-1.5">
                  <input type="date" value={t.due_date ?? ''} onChange={(e) => update(t, 'due_date', e.target.value)}
                    className={`h-7 rounded-md border bg-transparent px-1 text-xs ${isOverdue(t) ? 'border-destructive font-semibold text-destructive' : ''}`} />
                </td>
                <td className="px-3 py-1.5 text-muted-foreground">
                  {editing?.id === t.id && editing.field === 'notes'
                    ? <InlineText initial={t.notes ?? ''} onDone={(v) => { setEditing(null); if (v !== (t.notes ?? '')) update(t, 'notes', v) }} />
                    : <button type="button" onClick={() => setEditing({ id: t.id, field: 'notes' })} className="w-full min-h-7 text-left text-xs hover:underline">{t.notes || <span className="opacity-40">—</span>}</button>}
                </td>
                <td className="px-2 py-1.5 text-right">
                  {confirmDel === t.id ? (
                    <span className="flex items-center gap-2 whitespace-nowrap text-xs">
                      <span className="text-destructive">Supprimer ?</span>
                      <button type="button" className="font-medium text-destructive hover:underline" onClick={() => remove(t.id)}>Oui</button>
                      <button type="button" className="text-muted-foreground hover:underline" onClick={() => setConfirmDel(null)}>Non</button>
                    </span>
                  ) : (
                    <button type="button" title="Supprimer" onClick={() => setConfirmDel(t.id)} className="text-muted-foreground hover:text-destructive">✕</button>
                  )}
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
