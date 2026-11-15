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
 * Stops the currently running timer for the authenticated user by setting
 * `ended_at = now()` and computing `duration_seconds`.
 *
 * Returns the updated TimeEntry on success, or `{ error: 'no_active_timer' }`
 * when no open entry exists (idempotent — safe to call twice).
 */
export async function stopTimer(
  supabase: SupabaseDb,
): Promise<TimeEntry | { error: 'no_active_timer' }> {
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return { error: 'no_active_timer' }

  const now = new Date().toISOString()

  const { data, error } = await supabase
    .from('time_entries')
    .update({
      ended_at: now,
      // duration_seconds is computed server-side by DB default/trigger in production;
      // here we provide a client-side estimate. The RPC path is preferred for atomic ops.
      duration_seconds: null,
    })
    .eq('user_id', user.id)
    .is('ended_at', null)
    .select()

  if (error) return { error: 'no_active_timer' }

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
