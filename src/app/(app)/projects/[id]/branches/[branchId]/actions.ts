'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createServerClient } from '@/lib/supabase/server'
import { updateBranch, deleteBranch } from '@/lib/queries'

export async function updateBranchAction(formData: FormData): Promise<{ error?: string }> {
  const branch_id = formData.get('branch_id') as string
  const project_slug = formData.get('project_slug') as string
  const name = (formData.get('name') as string)?.trim()
  const allocated_hours = parseFloat(formData.get('allocated_hours') as string)

  if (!branch_id || !name || isNaN(allocated_hours) || allocated_hours < 0) {
    return { error: 'Données manquantes ou invalides.' }
  }

  try {
    const supabase = await createServerClient()
    await updateBranch(supabase, branch_id, name, allocated_hours)
    revalidatePath(`/projects/${project_slug}`)
    revalidatePath(`/projects/${project_slug}/branches/${branch_id}`)
    return {}
  } catch (err) {
    return { error: err instanceof Error ? err.message : 'Erreur inattendue.' }
  }
}

export async function deleteBranchAction(formData: FormData): Promise<void> {
  const branch_id = formData.get('branch_id') as string
  const project_slug = formData.get('project_slug') as string

  if (!branch_id || !project_slug) return

  const supabase = await createServerClient()
  await deleteBranch(supabase, branch_id)
  revalidatePath(`/projects/${project_slug}`)
  redirect(`/projects/${project_slug}`)
}
