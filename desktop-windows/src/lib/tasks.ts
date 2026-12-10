// Liste des tâches Shebam — logique pure partagée (web + app : copie identique
// dans desktop-windows/src/lib/tasks.ts). Aucun lien avec le timer.

export type TaskStatus = 'todo' | 'in_progress' | 'waiting' | 'done'

export interface Task {
  id: string
  client: string | null
  subject: string
  status: TaskStatus
  priority: 1 | 2 | 3
  due_date: string | null
  notes: string | null
  created_at: string
  completed_at: string | null
  member_ids: string[]
}

export const STATUS_ORDER: TaskStatus[] = ['todo', 'in_progress', 'waiting', 'done']

export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: 'À faire',
  in_progress: 'En cours',
  waiting: 'Attente retour',
  done: 'Terminé',
}

export const STATUS_TONE: Record<TaskStatus, 'grey' | 'yellow' | 'orange' | 'green'> = {
  todo: 'grey',
  in_progress: 'yellow',
  waiting: 'orange',
  done: 'green',
}

/** Prio croissante, puis dead line croissante (vides en dernier), puis plus récente d'abord. */
export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority
    if (a.due_date !== b.due_date) {
      if (!a.due_date) return 1
      if (!b.due_date) return -1
      return a.due_date < b.due_date ? -1 : 1
    }
    return a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0
  })
}

export interface TaskFilter {
  memberId?: string | null
  client?: string | null
  status?: TaskStatus | null
  showDone?: boolean
}

export function filterTasks(tasks: Task[], f: TaskFilter): Task[] {
  return tasks.filter((t) => {
    if (!f.showDone && f.status !== 'done' && t.status === 'done') return false
    if (f.memberId && !t.member_ids.includes(f.memberId)) return false
    if (f.client && (t.client ?? '').toLowerCase() !== f.client.toLowerCase()) return false
    if (f.status && t.status !== f.status) return false
    return true
  })
}

/** Noms de clients distincts des tâches (insensible à la casse), triés. */
export function clientNames(tasks: Task[]): string[] {
  const m = new Map<string, string>()
  for (const t of tasks) { const c = t.client?.trim(); if (c && !m.has(c.toLowerCase())) m.set(c.toLowerCase(), c) }
  return [...m.values()].sort((a, b) => a.localeCompare(b, 'fr'))
}

/** Nombre de tâches ouvertes par client. */
export function openByClient(tasks: Task[]): { name: string; open: number }[] {
  const m = new Map<string, { name: string; open: number }>()
  for (const t of tasks) {
    const c = t.client?.trim(); if (!c || t.status === 'done') continue
    const e = m.get(c.toLowerCase()) ?? { name: c, open: 0 }; e.open++; m.set(c.toLowerCase(), e)
  }
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}

/** Date locale du jour au format AAAA-MM-JJ. */
export function todayIso(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function isOverdue(t: Task, today: string = todayIso()): boolean {
  return !!t.due_date && t.status !== 'done' && t.due_date < today
}
