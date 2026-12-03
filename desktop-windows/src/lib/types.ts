export interface Project {
  id: string
  name: string
  slug: string
  status: 'active' | 'completed' | 'archived'
  created_by: string
  created_at: string
  color: string | null
  completed_at: string | null
  budget_ht: number | null
  member_count?: number
}

export interface BranchAssignment {
  user_id: string
  profiles: {
    first_name: string | null
    last_name: string | null
    full_name: string | null
  } | null
}

export interface ActiveEntry {
  id: string
  started_at: string
  user_id: string
}

export interface Branch {
  id: string
  name: string
  project_id: string
  allocated_hours: number
  color: string | null
  budget_ht: number | null
  status: string
  completed_at: string | null
  logged_seconds: number
  branch_assignments: BranchAssignment[]
  active_entries: ActiveEntry[]
}

export interface TimeEntry {
  id: string
  branch_id: string
  user_id: string
  started_at: string
  ended_at: string | null
  duration_seconds: number | null
}

export interface Profile {
  id: string
  first_name: string | null
  last_name: string | null
  full_name: string | null
  email: string | null
}

export interface HistoryEntry {
  id: string
  started_at: string
  ended_at: string | null
  duration_seconds: number | null
  user_full_name: string | null
  user_email: string | null
}

export interface HistorySession {
  branch_id: string
  branch_name: string
  total_seconds: number
  entries: HistoryEntry[]
}

export function formatSeconds(s: number): string {
  if (!s || s < 0) return '0 min'
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`
  return `${m} min`
}

export function formatEur(n: number): string {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n)
}

export function computeBranchStats(branch: { allocated_hours: number; logged_seconds: number }) {
  const allocated_seconds = branch.allocated_hours * 3600
  const consumed_pct = allocated_seconds > 0
    ? Math.round((branch.logged_seconds / allocated_seconds) * 100)
    : 0
  const remaining_seconds = Math.max(0, allocated_seconds - branch.logged_seconds)
  return { consumed_pct, remaining_seconds }
}
