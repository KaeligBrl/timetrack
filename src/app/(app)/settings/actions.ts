'use server'
import { revalidatePath } from 'next/cache'

import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'

export async function setProjectStatusAction(formData: FormData) {
  const projectId = String(formData.get('project_id') ?? '')
  const status = String(formData.get('status') ?? '')
  if (!projectId || (status !== 'active' && status !== 'archived')) redirect('/settings?projects=error')

  const supabase = await createServerClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) redirect('/login')

  const { error } = await supabase.from('projects').update({ status }).eq('id', projectId).eq('created_by', user.id)
  if (error) redirect('/settings?projects=error')
  redirect('/settings?projects=updated')
}

export async function deleteUserAction(formData: FormData) {
  const targetId = String(formData.get('user_id') ?? '')
  if (!targetId) redirect('/settings?team=error')

  const supabase = await createServerClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) redirect('/login')
  if (targetId === user.id) redirect('/settings?team=error')

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any).rpc('admin_delete_user', { p_user_id: targetId })
  if (error) { console.error('[deleteUserAction]', error.message); redirect('/settings?team=error') }
  redirect('/settings?team=deleted')
}

/** Paramètres › Équipe : nomme ou retire un admin (la base vérifie que l'appelant est admin). */
export async function setAdminAction(userId: string, admin: boolean): Promise<{ error?: string }> {
  const supabase = await createServerClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any).rpc('set_admin', { p_user_id: userId, p_admin: admin })
  if (!error) revalidatePath('/settings')
  return error ? { error: error.message } : {}
}

/** Paramètres › Équipe : ajoute un compte (prénom, nom, e-mail, mot de passe). */
export async function createMemberAction(input: { first_name: string; last_name: string; email: string; password: string }): Promise<{ error?: string }> {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Non connecté' }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: isAdmin } = await (supabase as any).rpc('is_admin')
  if (isAdmin !== true) return { error: 'Réservé aux admins.' }
  const { createMember } = await import('@/lib/create-member')
  let r: { id?: string; error?: string }
  try { r = await createMember(input) } catch {
    return { error: 'Création de compte indisponible : la clé SUPABASE_SERVICE_ROLE_KEY manque dans les variables d’environnement Vercel.' }
  }
  if (!r.error) revalidatePath('/settings')
  return r.error ? { error: r.error } : {}
}

/** Paramètres › Clients : marque un client « sans budget » (la base vérifie que l'appelant en est membre). */
export async function setNoBudgetAction(projectId: string, value: boolean): Promise<{ error?: string }> {
  const supabase = await createServerClient()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase as any).rpc('set_client_no_budget', { p_project_id: projectId, p_value: value })
  if (error) return { error: error.message }
  revalidatePath('/clients', 'layout')
  return {}
}
