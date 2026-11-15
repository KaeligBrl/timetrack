/**
 * Pure budget calculation helpers — no server/client dependencies.
 * Safe to import in both Server and Client Components.
 */

import type { Branch, Profile, TimeEntry } from '@/types/database'

/** A grouped work session: consecutive entries from the same branch+user within a time window. */
export type HistorySession = {
  branch: Pick<Branch, 'id' | 'name'> // only the columns returned by the query
  user: Pick<Profile, 'id' | 'full_name' | 'email'> // only the columns returned by the query
  started_at: string
  ended_at: string
  total_seconds: number
  entries: TimeEntry[]
}

/** Minimal entry shape required by groupIntoSessions — ended_at must not be null. */
type CompletedEntryShape = {
  started_at: string
  ended_at: string
  duration_seconds: number | null
}

/**
 * Groups a flat, pre-filtered list of completed time entries into sessions.
 * Two entries belong to the same session if the gap between
 * ended_at[i] and started_at[i+1] is ≤ windowMinutes * 60 seconds.
 *
 * Entries are sorted by started_at before grouping.
 */
export function groupIntoSessions<T extends CompletedEntryShape>(
  entries: T[],
  windowMinutes: number,
): Array<{ started_at: string; ended_at: string; total_seconds: number; entries: T[] }> {
  if (entries.length === 0) return []

  const windowSeconds = windowMinutes * 60
  const sorted = [...entries].sort(
    (a, b) => new Date(a.started_at).getTime() - new Date(b.started_at).getTime(),
  )

  const sessions: Array<{ started_at: string; ended_at: string; total_seconds: number; entries: T[] }> = []
  let current: { started_at: string; ended_at: string; total_seconds: number; entries: T[] } = {
    started_at: sorted[0].started_at,
    ended_at: sorted[0].ended_at,
    total_seconds: sorted[0].duration_seconds ?? 0,
    entries: [sorted[0]],
  }

  for (let i = 1; i < sorted.length; i++) {
    const entry = sorted[i]
    const gap =
      (new Date(entry.started_at).getTime() - new Date(current.ended_at).getTime()) / 1000
    if (gap <= windowSeconds) {
      // Merge into current session
      current.ended_at = entry.ended_at
      current.total_seconds += entry.duration_seconds ?? 0
      current.entries.push(entry)
    } else {
      sessions.push(current)
      current = {
        started_at: entry.started_at,
        ended_at: entry.ended_at,
        total_seconds: entry.duration_seconds ?? 0,
        entries: [entry],
      }
    }
  }
  sessions.push(current)
  return sessions
}

export type BranchStats = {
  allocated_hours: number
  logged_seconds: number
}

/**
 * Computes per-branch budget stats.
 * - `consumed_pct`: percentage of allocated budget used, rounded to one decimal.
 * - `remaining_seconds`: remaining budget in seconds (clamped to 0).
 * Guard: when allocated_hours is 0 returns consumed_pct = 0, not Infinity.
 */
export function computeBranchStats(b: BranchStats): {
  consumed_pct: number
  remaining_seconds: number
} {
  const total = b.allocated_hours * 3600
  if (total === 0) return { consumed_pct: 0, remaining_seconds: 0 }
  return {
    consumed_pct: Math.round((b.logged_seconds / total) * 1000) / 10,
    remaining_seconds: Math.max(0, total - b.logged_seconds),
  }
}

/**
 * Aggregates stats across all branches of a project.
 * Returns total allocated seconds, total logged seconds, and overall consumed %.
 */
export function computeProjectStats(branches: BranchStats[]): {
  total_allocated_seconds: number
  logged_seconds: number
  consumed_pct: number
} {
  const total_allocated_seconds = branches.reduce(
    (sum, b) => sum + b.allocated_hours * 3600,
    0,
  )
  const logged_seconds = branches.reduce((sum, b) => sum + b.logged_seconds, 0)
  const consumed_pct =
    total_allocated_seconds === 0
      ? 0
      : Math.round((logged_seconds / total_allocated_seconds) * 1000) / 10
  return { total_allocated_seconds, logged_seconds, consumed_pct }
}
