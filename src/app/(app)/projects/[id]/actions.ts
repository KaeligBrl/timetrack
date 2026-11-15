'use server'

import { revalidatePath } from 'next/cache'
import { createServerClient } from '@/lib/supabase/server'
import { createBranch, assignUserToBranch } from '@/lib/queries'

/**
 * Server action: creates a new branch for the project.
 * Expects FormData with: project_id, name, allocated_hours.
 * Returns { error } on failure so callers (e.g. useActionState) can surface the message in-page.
 */
export async function createBranchAction(formData: FormData): Promise<{ error?: string }> {
  const project_id = formData.get('project_id') as string
  const name = formData.get('name') as string
  const allocated_hours = parseFloat(formData.get('allocated_hours') as string)

  if (!project_id || !name || isNaN(allocated_hours)) {
    return { error: 'Données manquantes ou invalides' }
  }

  try {
    const supabase = await createServerClient()
    await createBranch(supabase, project_id, name, allocated_hours)
    revalidatePath(`/projects/${project_id}`)
    return {}
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Erreur inattendue' }
  }
}

/**
 * Void-returning wrapper for use as a form `action` prop.
 * React's JSX form action type requires Promise<void>; the error is discarded at
 * the form level (wire up createBranchAction via useActionState for inline errors).
 */
export async function createBranchFormAction(formData: FormData): Promise<void> {
  await createBranchAction(formData)
}

/**
 * Server action — assigns a user to a branch.
 * Expects FormData with: branch_id, user_id.
 */
export async function assignUserFormAction(formData: FormData): Promise<void> {
  const branch_id = formData.get('branch_id') as string
  const user_id = formData.get('user_id') as string

  if (!branch_id || !user_id) return

  const supabase = await createServerClient()
  await assignUserToBranch(supabase, branch_id, user_id)
  revalidatePath('/projects/[id]', 'page')
}
