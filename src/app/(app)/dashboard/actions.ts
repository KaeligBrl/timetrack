'use server'

import { revalidatePath } from 'next/cache'
import { createServerClient } from '@/lib/supabase/server'
import { createProject, addProjectMember } from '@/lib/queries'

/**
 * Server action: create a new project from a form submission.
 * Expects formData to contain "name".
 * Throws on validation/DB errors (Next.js error boundary handles display).
 */
export async function createProjectAction(formData: FormData): Promise<void> {
  const name = (formData.get('name') as string | null)?.trim()
  if (!name) throw new Error('Le nom du projet est obligatoire.')

  const supabase = await createServerClient()
  await createProject(supabase, name)
  revalidatePath('/dashboard')
}

/**
 * Server action: add a member (by UUID) to a project.
 * Expects formData to contain "project_id" and "user_id".
 * Per Ruling C4: takes user_id directly (no email lookup).
 * Throws on validation/DB errors (Next.js error boundary handles display).
 */
export async function addMemberAction(formData: FormData): Promise<void> {
  const project_id = (formData.get('project_id') as string | null)?.trim()
  const user_id = (formData.get('user_id') as string | null)?.trim()

  if (!project_id || !user_id) throw new Error('Données manquantes.')

  const supabase = await createServerClient()
  await addProjectMember(supabase, project_id, user_id)
  revalidatePath('/dashboard')
}

/** Save the connected user's first and last name; the Auth trigger mirrors them to profiles. */
export async function updateProfileAction(formData: FormData): Promise<void> {
  const first_name = (formData.get('first_name') as string | null)?.trim() ?? ''
  const last_name = (formData.get('last_name') as string | null)?.trim() ?? ''
  if (!first_name || !last_name) throw new Error('Le prénom et le nom sont obligatoires.')
  const supabase = await createServerClient()
  const { error } = await supabase.auth.updateUser({ data: { first_name, last_name, full_name: first_name + ' ' + last_name } })
  if (error) throw new Error(error.message)
  revalidatePath('/dashboard')
  revalidatePath('/projects/[id]', 'page')
}
