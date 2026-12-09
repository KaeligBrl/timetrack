import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database, TimeEntry } from '@/types/database'
import { slotEnd } from '@/lib/workHours'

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
 * Checks if the active timer has gone past the user's configured end-of-day.
 * If so, stops it at the day_end time of the day it started (not now).
 * Returns the patched entry, or null if nothing needed to be done.
 */
export async function autoStopOverdueTimer(
  supabase: SupabaseDb,
): Promise<TimeEntry | null> {
  // 1. Active timer
  const entry = await getActiveTimer(supabase)
  if (!entry) return null

  // 2. User preferences for day_end
  const { data: prefs } = await supabase.rpc('get_preferences')
  const p = (prefs as Record<string, string | null> | null) ?? {}

  // 3. Fin du créneau (début de pause ou fin de journée) le jour du démarrage
  const startedAt = new Date(entry.started_at)
  const dayEnd = slotEnd(startedAt, { day_end: p.day_end ?? '18:00', pause_start: p.pause_start, pause_end: p.pause_end })

  // 4. Only auto-stop if that boundary is in the past
  if (!dayEnd || dayEnd >= new Date()) return null

  const endedAt = dayEnd.toISOString()
  const duration = Math.max(0, Math.round((dayEnd.getTime() - startedAt.getTime()) / 1000))

  const { data, error } = await supabase
    .from('time_entries')
    .update({ ended_at: endedAt, duration_seconds: duration })
    .eq('id', entry.id)
    .is('ended_at', null)
    .select()
    .single()

  if (error || !data) return null
  return data as TimeEntry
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
