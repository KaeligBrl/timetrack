'use server'

import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'

/** Première connexion : remplace le mot de passe donné à l'inscription. */
export async function setFirstPassword(password: string, confirmation: string): Promise<{ error?: string }> {
  if (password.length < 8) return { error: 'Le mot de passe doit contenir au moins 8 caractères.' }
  if (password !== confirmation) return { error: 'Les deux mots de passe ne correspondent pas.' }

  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { error } = await supabase.auth.updateUser({ password, data: { must_change_password: false } })
  if (error) {
    if (/different|same/i.test(error.message)) return { error: 'Choisis un mot de passe différent de celui reçu à l’inscription.' }
    return { error: error.message }
  }
  redirect('/accueil')
}
