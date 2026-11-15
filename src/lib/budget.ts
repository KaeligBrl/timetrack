/**
 * Pure budget calculation helpers — no server/client dependencies.
 * Safe to import in both Server and Client Components.
 */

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
