// Liste des tâches Shebam — logique pure partagée (web + app : copie identique
// dans desktop-windows/src/lib/tasks.ts). Aucun lien avec le timer.

export type TaskStatus = string

/** Clé réservée de l'état « Terminé » (renommable, non supprimable). */
export const DONE = 'done'

export interface Task {
  id: string
  client: string | null
  subject: string
  status: TaskStatus
  priority: number
  due_date: string | null
  notes: string | null
  created_at: string
  completed_at: string | null
  member_ids: string[]
  /** Ordre manuel (glisser-déposer) ; null = selon prio/dead line. */
  position?: number | null
  /** Archivée (bouton « Archiver ») : masquée sauf dans le filtre « Archivées ». */
  archived_at?: string | null
}

/** Valeurs des listes modifiables (tables task_statuses, task_priorities, task_clients). */
export interface StatusOpt { key: string; label: string; color: string; position: number }
export interface PrioOpt { value: number; label: string; color: string }
export interface ClientOpt { id: string; name: string; color: string | null }

export const DEFAULT_STATUSES: StatusOpt[] = [
  { key: 'todo', label: 'À faire', color: '#94a3b8', position: 1 },
  { key: 'in_progress', label: 'En cours', color: '#eab308', position: 2 },
  { key: 'waiting', label: 'Attente retour', color: '#ea580c', position: 3 },
  { key: DONE, label: 'Terminé', color: '#16a34a', position: 99 },
]
export const DEFAULT_PRIOS: PrioOpt[] = [
  { value: 1, label: 'P1', color: '#dc2626' },
  { value: 2, label: 'P2', color: '#ea580c' },
  { value: 3, label: 'P3', color: '#94a3b8' },
]

/** Style d'une pastille colorée (fond clair + texte de la couleur). */
export function chipStyle(color: string | null | undefined): { background: string; color: string } {
  const c = /^#[0-9a-f]{6}$/i.test(color ?? '') ? color! : '#94a3b8'
  return { background: `${c}2e`, color: c }
}

/** Pastille d'une personne : fond plein à sa couleur, texte noir ou blanc selon ce qui se lit le mieux. */
export function personChipStyle(color: string | null | undefined): { background: string; color: string; fontWeight: number; textShadow: string } | undefined {
  if (!/^#[0-9a-f]{6}$/i.test(color ?? '')) return undefined
  const n = parseInt(color!.slice(1), 16)
  const lin = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }
  const L = 0.2126 * lin(n >> 16) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255)
  // Contraste WCAG : on garde le texte (noir ou blanc) qui contraste le plus avec le fond
  const dark = (L + 0.05) / 0.05 > 1.05 / (L + 0.05)
  // Contour léger de la couleur opposée : le prénom reste net même sur les couleurs moyennes (rouge, bleu, vert vif)
  return {
    background: color!, color: dark ? '#111827' : '#ffffff', fontWeight: 600,
    textShadow: dark ? '0 0 2px rgba(255,255,255,.9), 0 0 1px rgba(255,255,255,.9)' : '0 0 2px rgba(0,0,0,.75), 0 0 1px rgba(0,0,0,.75)',
  }
}

/** Prochaine valeur de prio libre (pour « + Ajouter »). */
export function nextPrioValue(prios: PrioOpt[]): number {
  return prios.reduce((m, p) => Math.max(m, p.value), 0) + 1
}

/** Ordre manuel d'abord (position), sinon prio croissante, puis dead line croissante (vides en dernier), puis plus récente d'abord. */
export function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    const pa = a.position ?? null, pb = b.position ?? null
    if (pa !== null && pb !== null && pa !== pb) return pa - pb
    if (pa !== null && pb === null) return -1
    if (pa === null && pb !== null) return 1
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
  /** true = uniquement les archivées ; sinon elles sont masquées. Les terminées restent visibles. */
  archived?: boolean
}

export function filterTasks(tasks: Task[], f: TaskFilter): Task[] {
  return tasks.filter((t) => {
    if (!!f.archived !== !!t.archived_at) return false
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
    const c = t.client?.trim(); if (!c || t.status === DONE) continue
    const e = m.get(c.toLowerCase()) ?? { name: c, open: 0 }; e.open++; m.set(c.toLowerCase(), e)
  }
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}

/** Position à donner à une ligne déposée entre deux autres (bornes facultatives). */
export function positionBetween(before?: number | null, after?: number | null): number {
  if (before != null && after != null) return (before + after) / 2
  if (before != null) return before + 1
  if (after != null) return after - 1
  return 0
}

/** Nouvelle position après glisser-déposer de `dragId` juste avant `targetId` dans `list`. */
export function dropPosition(list: Task[], dragId: string, targetId: string): number | null {
  const rest = list.filter((t) => t.id !== dragId)
  const i = rest.findIndex((t) => t.id === targetId)
  if (i < 0 || dragId === targetId) return null
  return positionBetween(rest[i - 1]?.position ?? null, rest[i].position ?? i)
}

/** Nouvelle position quand `dragId` est déposé avant (after=false) ou après (after=true) `targetId`. */
export function dropPositionAt(list: Task[], dragId: string, targetId: string, after: boolean): number | null {
  if (dragId === targetId) return null
  const rest = list.filter((t) => t.id !== dragId)
  const i = rest.findIndex((t) => t.id === targetId)
  if (i < 0) return null
  const pos = (k: number) => rest[k]?.position ?? k
  return after
    ? positionBetween(pos(i), i + 1 < rest.length ? pos(i + 1) : null)
    : positionBetween(i > 0 ? pos(i - 1) : null, pos(i))
}

/**
 * Déplace `dragId` avant/après `targetId` dans l'ordre manuel de TOUTES les tâches, puis renumérote
 * 0, 1, 2… Renvoie seulement les tâches dont la position change. Fiable même si des tâches
 * n'avaient pas encore de position (import) ou en avaient des égales.
 */
export function reorderPositions(all: Task[], dragId: string, targetId: string, after: boolean): { id: string; position: number }[] {
  if (dragId === targetId) return []
  const order = sortTasks(all)
  const dragged = order.find((t) => t.id === dragId)
  if (!dragged) return []
  const rest = order.filter((t) => t.id !== dragId)
  const i = rest.findIndex((t) => t.id === targetId)
  if (i < 0) return []
  rest.splice(after ? i + 1 : i, 0, dragged)
  return rest.map((t, k) => ({ id: t.id, position: k })).filter((x, k) => rest[k].position !== x.position)
}

export type SortKey = 'client' | 'subject' | 'team' | 'status' | 'priority' | 'due_date' | 'notes'
export type SortState = { key: SortKey; dir: 'asc' | 'desc' } | null

/** Tri par colonne (clic sur l'en-tête). Valeurs vides toujours en dernier ; à égalité, ordre actuel conservé. */
export function sortByColumn(tasks: Task[], sort: SortState, ctx: { statusOrder?: string[]; personName?: (id: string) => string } = {}): Task[] {
  if (!sort) return tasks
  const val = (t: Task): string | number | null => {
    switch (sort.key) {
      case 'status': { const i = ctx.statusOrder?.indexOf(t.status) ?? -1; return i < 0 ? null : i }
      case 'priority': return t.priority
      case 'team': return t.member_ids.length ? t.member_ids.map((id) => ctx.personName?.(id) ?? id).sort().join(', ').toLowerCase() : null
      default: { const v = t[sort.key]; return v ? String(v).toLowerCase() : null }
    }
  }
  const sign = sort.dir === 'asc' ? 1 : -1
  return tasks.map((t, i) => ({ t, i, v: val(t) })).sort((a, b) => {
    if (a.v === null || b.v === null) return a.v === b.v ? a.i - b.i : a.v === null ? 1 : -1
    if (a.v === b.v) return a.i - b.i
    const c = typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : String(a.v).localeCompare(String(b.v), 'fr')
    return c * sign
  }).map((x) => x.t)
}

/** Clic sur un en-tête : croissant → décroissant → ordre manuel. */
export function nextSort(cur: SortState, key: SortKey): SortState {
  if (!cur || cur.key !== key) return { key, dir: 'asc' }
  return cur.dir === 'asc' ? { key, dir: 'desc' } : null
}

/** Date locale du jour au format AAAA-MM-JJ. */
export function todayIso(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function isOverdue(t: Task, today: string = todayIso()): boolean {
  return !!t.due_date && t.status !== DONE && t.due_date < today
}
