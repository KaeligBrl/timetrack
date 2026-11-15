'use server'

import { revalidatePath } from 'next/cache'
import { createServerClient } from '@/lib/supabase/server'
import { createBranch } from '@/lib/queries'

/**
 * Server action: creates a new branch for the project.
 * Expects FormData with: project_id, name, allocated_hours.
 */
export async function createBranchAction(formData: FormData): Promise<void> {
  const project_id = formData.get('project_id') as string
  const name = formData.get('name') as string
  const allocated_hours = parseFloat(formData.get('allocated_hours') as string)

  if (!project_id || !name || isNaN(allocated_hours)) return

  const supabase = await createServerClient()
  await createBranch(supabase, project_id, name, allocated_hours)

  revalidatePath(`/projects/${project_id}`)
}
