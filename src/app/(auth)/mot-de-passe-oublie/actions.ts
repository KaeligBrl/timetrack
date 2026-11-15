'use server'

import { headers } from 'next/headers'
import { createServerClient } from '@/lib/supabase/server'

export async function requestPasswordReset(emailInput: string): Promise<{ error?: string; message?: string }> {
  const email = emailInput.trim().toLowerCase()
  if (!email) return { error: 'Veuillez renseigner votre adresse e-mail.' }

  const headerStore = await headers()
  const host = headerStore.get('x-forwarded-host') ?? headerStore.get('host')
  const protocol = headerStore.get('x-forwarded-proto') ?? 'https'
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? (host ? protocol + '://' + host : '')
  if (!siteUrl) return { error: 'Impossible de déterminer l’adresse du site. Contactez l’administrateur.' }

  const supabase = await createServerClient()
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: new URL('/auth/callback?next=%2Freinitialiser-mot-de-passe', siteUrl).toString(),
  })

  if (error) return { error: error.message }
  return { message: 'Si un compte correspond à cette adresse, un e-mail de réinitialisation vient de lui être envoyé.' }
}
