export interface Project {
  id: string
  name: string
  slug: string
  status: 'active' | 'completed' | 'archived'
  color: string | null
  completed_at: string | null
  budget_ht: number | null
  share_token?: string | null
  tjm?: number | null
  contact_name?: string | null
  contact_email?: string | null
  contact_phone?: string | null
  client_notes?: string | null
  no_budget?: boolean
}

export interface BranchComment {
  id: string
  user_id: string
  user_name: string
  user_color: string | null
  body: string
  created_at: string
  parent_id: string | null
  edited_at: string | null
  resolved_at: string | null
  resolved_by_name: string | null
}

export interface BranchNote {
  id: string
  user_id: string
  user_name: string
  user_color: string | null
  body: string
  created_at: string
  edited_at: string | null
}

export interface BranchAssignment {
  user_id: string
  profiles: {
    first_name: string | null
    last_name: string | null
    full_name: string | null
    color?: string | null
  } | null
}

export interface Branch {
  id: string
  name: string
  project_id: string
  allocated_hours: number
  /** 'monthly' : le temps alloué est par mois (mission récurrente) */
  allocation_period: 'total' | 'monthly'
  color: string | null
  budget_ht: number | null
  status: string
  completed_at: string | null
  due_date?: string | null
  logged_seconds: number
  /** Temps passé depuis le 1er du mois en cours */
  month_logged_seconds: number
  /** Part enregistrée par le chrono IA (hooks Claude Code). */
  ai_seconds: number
  /** Site WordPress relié au chrono IA. */
  ai_site?: string | null
  branch_assignments: BranchAssignment[]
}

export interface Member {
  id: string
  first_name: string | null
  last_name: string | null
  full_name: string | null
  email: string | null
  /** Couleur personnelle choisie dans « Mon profil » (#RRGGBB), null = automatique. */
  color?: string | null
  /** Photo de profil (bucket public « avatars »), null = initiale. */
  avatar_url?: string | null
}

export interface ActiveTimer {
  id: string
  branch_id: string
  started_at: string
  branch_name: string
  project_name: string
  note?: string | null
  no_budget?: boolean
}

export interface HistoryRow {
  id: string
  started_at: string
  duration_seconds: number
  branch_name: string
  user_name: string
}

export interface BranchEntry {
  id: string
  started_at: string
  ended_at: string | null
  duration_seconds: number
  user_name: string
  user_id?: string
  note?: string | null
}

export interface CalendarEntry {
  id: string
  branch_id: string
  started_at: Date
  ended_at: Date
  duration_seconds: number
  branch_name: string
  branch_color: string | null
  project_name: string
  user_id: string
  user_name: string
  user_color: string | null
  note?: string | null
}

export interface Preferences {
  week_start: string
  week_end: string
  day_start: string
  day_end: string
  pause_start: string | null
  pause_end: string | null
  taux_horaire: number | null
}

export interface ProjectTimeSummary {
  allocated_seconds: number
  actual_seconds: number
  delta_seconds: number
}

export function displayName(m: { first_name?: string | null; last_name?: string | null; full_name?: string | null; email?: string | null } | null | undefined, fallback = 'Utilisateur'): string {
  if (!m) return fallback
  // Prénom seul (pas de nom de famille à l'affichage)
  if (m.first_name) return m.first_name
  return m.full_name?.split(' ')[0] || m.email || fallback
}

export function assigneeName(a: BranchAssignment): string {
  return displayName(a.profiles, a.user_id)
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  return name.slice(0, 2).toUpperCase()
}

// "1h 05m" / "12m" — format des vues client/projet
export function formatDuration(s: number): string {
  const sec = Math.max(0, Math.floor(s || 0))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`
  return `${m}m`
}

// "1h 05m" / "4m 12s" — format des KPI du dashboard
export function formatKpi(s: number): string {
  const sec = Math.max(0, Math.floor(s || 0))
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`
  return `${m}m ${String(sec % 60).padStart(2, '0')}s`
}

// "1h05" / "12m" — format compact du calendrier
export function formatCompact(s: number): string {
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h > 0) return `${h}h${String(m).padStart(2, '0')}`
  return `${m}m`
}

export function formatElapsed(s: number): string {
  const sec = Math.max(0, Math.floor(s))
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(Math.floor(sec / 3600))}:${p(Math.floor((sec % 3600) / 60))}:${p(sec % 60)}`
}

export function formatEur(n: number): string {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n)
}

export function parseNum(v: string): number | null {
  if (!v.trim()) return null
  const n = parseFloat(v.replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

export function slugify(name: string): string {
  return name.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
}

export function consumedPct(loggedSeconds: number, allocatedHours: number): number {
  const alloc = allocatedHours * 3600
  return alloc > 0 ? Math.floor((loggedSeconds / alloc) * 100) : 0
}

export function toDateInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function toTimeInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getHours())}:${p(d.getMinutes())}`
}

export function combineDateTime(date: string, time: string): Date {
  const [y, mo, d] = date.split('-').map(Number)
  const [h, mi] = time.split(':').map(Number)
  return new Date(y, mo - 1, d, h, mi, 0, 0)
}

export function manualEntryError(msg: string): string {
  if (msg.includes('time_overlap')) return 'Ce créneau chevauche une entrée existante. Modifie les horaires.'
  if (msg.includes('not_assigned')) return "Tu n'es pas assigné à ce projet."
  if (msg.includes('invalid_time_range')) return 'Plage horaire invalide.'
  return msg
}
