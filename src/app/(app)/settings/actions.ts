'use server'

import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'

export async function changePasswordAction(formData: FormData) {
  const password = String(formData.get('new_password') ?? '')
  const confirmation = String(formData.get('confirm_password') ?? '')

  if (password.length < 8) {
    redirect('/settings?password=too-short')
  }
  if (password !== confirmation) {
    redirect('/settings?password=mismatch')
  }

  const supabase = await createServerClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) redirect('/login')

  const { error } = await supabase.auth.updateUser({ password })
  if (error) redirect('/settings?password=error')

  redirect('/settings?password=updated')
}

export async function setProjectStatusAction(formData: FormData) {
  const projectId = String(formData.get('project_id') ?? '')
  const status = String(formData.get('status') ?? '')
  if (!projectId || (status !== 'active' && status !== 'archived')) {
    redirect('/settings?projects=error')
  }

  const supabase = await createServerClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) redirect('/login')

  const { error } = await supabase
    .from('projects')
    .update({ status })
    .eq('id', projectId)
    .eq('created_by', user.id)

  if (error) redirect('/settings?projects=error')
  redirect('/settings?projects=updated')
}
