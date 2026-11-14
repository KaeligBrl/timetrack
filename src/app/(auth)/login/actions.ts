'use server'

import { redirect } from 'next/navigation'
import { createServerClient } from '@/lib/supabase/server'
import { signInWithPassword } from '@/lib/auth'

/**
 * Sign in with email + password.
 * On error: returns `{ error: string }` so the client can display it.
 * On success: redirects to /dashboard (never returns).
 */
export async function signIn(
  email: string,
  password: string,
): Promise<{ error: string }> {
  const supabase = await createServerClient()
  const result = await signInWithPassword(email, password, supabase)
  if (result) return result
  redirect('/dashboard')
}

/**
 * Sign out the current user and redirect to /login.
 */
export async function signOut(): Promise<never> {
  const supabase = await createServerClient()
  await supabase.auth.signOut()
  redirect('/login')
}
