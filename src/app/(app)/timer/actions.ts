'use server'

import { revalidatePath } from 'next/cache'
import { createServerClient } from '@/lib/supabase/server'
import { startTimer, stopTimer } from '@/lib/timer'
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
export async function stopTimerAction(): Promise<TimeEntry | { error: 'no_active_timer' }> {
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

  const { getUserBranchesForProject } = await import('@/lib/queries')
  return getUserBranchesForProject(supabase, project_id, user.id)
}
