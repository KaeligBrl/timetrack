'use server'

import { revalidatePath } from 'next/cache'
import { createServerClient } from '@/lib/supabase/server'
import { startTimer, stopTimer } from '@/lib/timer'
import { getUserBranchesForProject } from '@/lib/queries'
import type { TimeEntry } from '@/types/database'

/**
 * Server action — starts a timer on the given branch.
 * Atomically stops any running timer first (via the start_timer RPC).
 * Revalidates dashboard and project pages so the active-timer badge refreshes.
 */
export async function startTimerAction(
  branch_id: string,
): Promise<TimeEntry | { error: string }> {
  const supabase = await createServerClient()
  const result = await startTimer(supabase, branch_id)

  revalidatePath('/dashboard')
  revalidatePath('/projects/[id]', 'page')

  return result
}

/**
 * Server action — stops the currently running timer for the authenticated user.
 * Revalidates dashboard and project pages.
 */
export async function stopTimerAction(): Promise<TimeEntry | { error: string }> {
  const supabase = await createServerClient()
  const result = await stopTimer(supabase)

  revalidatePath('/dashboard')
  revalidatePath('/projects/[id]', 'page')

  return result
}

/**
 * Server action — fetches branches the current user is assigned to for a project.
 * Used by StartTimerModal to populate the branch selector client-side.
 */
export async function getUserBranchesAction(project_id: string) {
  const supabase = await createServerClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return []

  return getUserBranchesForProject(supabase, project_id, user.id)
}


/**
 * Creates a completed time entry for a past or current time range.
 * The database RPC validates assignment and prevents overlapping entries.
 */
export async function createManualTimeEntryAction(
  branch_id: string,
  started_at: string,
  ended_at: string,
): Promise<TimeEntry | { error: string }> {
  const supabase = await createServerClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return { error: 'not_authenticated' }

  const start = new Date(started_at)
  const end = new Date(ended_at)
  if (
    !branch_id ||
    !Number.isFinite(start.getTime()) ||
    !Number.isFinite(end.getTime()) ||
    end.getTime() <= start.getTime()
  ) {
    return { error: 'invalid_time_range' }
  }

  const { data, error } = await supabase.rpc('create_manual_time_entry', {
    p_branch_id: branch_id,
    p_started_at: start.toISOString(),
    p_ended_at: end.toISOString(),
  })

  if (error) return { error: error.message }

  const rows = data as TimeEntry[] | null
  if (!rows?.length) return { error: 'no_data_returned' }

  revalidatePath('/dashboard')
  revalidatePath('/projects/[id]', 'page')
  return rows[0]
}
