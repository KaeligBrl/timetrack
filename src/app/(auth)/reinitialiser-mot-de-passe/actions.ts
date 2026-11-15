'use server'

import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'

export async function updatePassword(password: string, confirmation: string): Promise<{ error?: string }> {
  if (password.length < 8) return { error: 'Le mot de passe doit contenir au moins 8 caractères.' }
  if (password !== confirmation) return { error: 'Les deux mots de passe ne correspondent pas.' }

  const supabase = await createServerClient()
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) return { error: 'Le lien de réinitialisation est invalide ou a expiré. Demandez un nouveau lien.' }

  const { error } = await supabase.auth.updateUser({ password })
  if (error) return { error: error.message }
  await supabase.auth.signOut()
  redirect('/login?password_updated=1')
}
