import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, TimeEntry } from '@/types/database'

type SupabaseDb = SupabaseClient<Database>

/**
 * Calls the `start_timer` Postgres RPC, which atomically:
 * 1. Stops any currently running timer for the user.
 * 2. Inserts a new time_entry for the given branch.
 *
 * Returns the new TimeEntry row on success, or `{ error: string }` on failure
 * (e.g. `'not_assigned'` when the user is not assigned to the branch — C5).
 */
export async function startTimer(
  supabase: SupabaseDb,
  branch_id: string,
): Promise<TimeEntry | { error: string }> {
  const { data, error } = await supabase.rpc('start_timer', { p_branch_id: branch_id })

  if (error) return { error: error.message }

  const rows = data as TimeEntry[] | null
  if (!rows || rows.length === 0) return { error: 'no_data_returned' }

  return rows[0]
}

/**
 * Calls the `stop_timer` Postgres RPC, which atomically:
 * 1. Sets `ended_at = now()` on the user's running timer.
 * 2. Computes `duration_seconds = EXTRACT(EPOCH FROM (now() - started_at))`.
 *
 * Returns the updated TimeEntry on success.
 * Returns `{ error: 'no_active_timer' }` when no open entry exists (idempotent).
 * Returns `{ error: string }` with the DB error message for any other failure,
 * so connection failures are not silently misreported as "no timer running".
 */
export async function stopTimer(
  supabase: SupabaseDb,
): Promise<TimeEntry | { error: string }> {
  const { data, error } = await supabase.rpc('stop_timer')

  // Distinguish a real DB error from "0 rows updated" (no active timer).
  if (error) return { error: error.message }

  const rows = data as TimeEntry[] | null
  if (!rows || rows.length === 0) return { error: 'no_active_timer' }

  return rows[0]
}

/**
 * Returns the currently running TimeEntry for the authenticated user,
 * or `null` if no timer is active.
 */
export async function getActiveTimer(
  supabase: SupabaseDb,
): Promise<TimeEntry | null> {
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return null

  const { data, error } = await supabase
    .from('time_entries')
    .select('*')
    .eq('user_id', user.id)
    .is('ended_at', null)
    .limit(1)
    .single()

  // PGRST116 = no rows found — not an error for us
  if (error || !data) return null

  return data as TimeEntry
}
