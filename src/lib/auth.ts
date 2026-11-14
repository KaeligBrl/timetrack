import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'

/**
 * Core sign-in logic, extracted from the server action so it can be unit-tested
 * without the Next.js 'use server' transform.
 *
 * Returns `{ error: string }` on failure, `null` on success.
 */
export async function signInWithPassword(
  email: string,
  password: string,
  supabase: SupabaseClient<Database>,
): Promise<{ error: string } | null> {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) {
    return { error: 'Invalid login credentials' }
  }
  return null
}
