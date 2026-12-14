'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'

export async function updateProfileAction(formData: FormData): Promise<void> {
  const firstName = (formData.get('first_name') as string | null)?.trim() ?? ''
  const lastName = (formData.get('last_name') as string | null)?.trim() ?? ''
  if (!firstName || !lastName) throw new Error('Le prénom et le nom sont obligatoires.')

  const supabase = await createServerClient()
  const { error } = await supabase.auth.updateUser({
    data: { first_name: firstName, last_name: lastName, full_name: firstName + ' ' + lastName },
  })
  if (error) throw new Error(error.message)
  revalidatePath('/profile')
  revalidatePath('/dashboard')
  revalidatePath('/clients/[id]', 'page')
}

/** Couleur personnelle (#RRGGBB) ; vide ou « auto » = couleur automatique. */
export async function updateColorAction(formData: FormData): Promise<void> {
  const raw = String(formData.get('color') ?? '').trim()
  const reset = formData.get('reset') === '1'
  const color = reset || !raw ? null : raw.toUpperCase()
  if (color && !/^#[0-9A-F]{6}$/.test(color)) throw new Error('Couleur invalide.')

  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { error } = await supabase.from('profiles').update({ color }).eq('id', user.id)
  if (error) throw new Error(error.message)
  revalidatePath('/', 'layout')
  redirect('/profile?color=saved')
}

export async function changePasswordAction(formData: FormData) {
  const password = String(formData.get('new_password') ?? '')
  const confirmation = String(formData.get('confirm_password') ?? '')
  if (password.length < 8) redirect('/profile?password=too-short')
  if (password !== confirmation) redirect('/profile?password=mismatch')

  const supabase = await createServerClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) redirect('/login')

  const { error } = await supabase.auth.updateUser({ password })
  if (error) redirect('/profile?password=error')
  redirect('/profile?password=updated')
}

/** Enregistre l'URL de la photo de profil (déjà envoyée dans le bucket « avatars ») ; null = retirer. */
export async function setAvatarAction(url: string | null): Promise<{ error?: string }> {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Non connecté' }
  if (url && !url.includes('/storage/v1/object/public/avatars/' + user.id + '/')) return { error: 'Adresse invalide' }
  const { error } = await supabase.from('profiles').update({ avatar_url: url }).eq('id', user.id)
  revalidatePath('/', 'layout')
  return error ? { error: error.message } : {}
}
