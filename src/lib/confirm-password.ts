import { createClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/supabase/admin'

// Serveur uniquement : partagé par le coffre et la connexion Touch ID / Windows Hello.
const MAX_ATTEMPTS = 5
const WINDOW_MIN = 15

export class Refused extends Error {
  constructor(message: string, readonly status = 400) { super(message) }
}
export type Admin = ReturnType<typeof createAdminClient>
type Result<T> = { data: T; error: { message: string } | null }

/** Toute erreur de base arrête l'opération : on ne continue jamais sans certitude. */
export function ok<T>(r: Result<T>): T {
  if (r.error) throw new Error(r.error.message)
  return r.data
}

/** Redemande le mot de passe du compte. L'essai est compté AVANT la vérification, pour bloquer aussi les essais simultanés. */
export async function confirmPassword(admin: Admin, user: { id: string; email?: string }, password: unknown) {
  if (typeof password !== 'string' || !password) throw new Refused('Saisis le mot de passe de ton compte.')
  if (!user.email) throw new Refused('Compte sans adresse e-mail.', 403)
  const since = new Date(Date.now() - WINDOW_MIN * 60_000).toISOString()
  ok(await admin.from('vault_attempts').delete().lt('created_at', since)) // aucune trace au-delà du délai de blocage
  const attempt = ok(await admin.from('vault_attempts').insert({ user_id: user.id }).select('id').single()) as { id: number }
  const { count, error } = await admin.from('vault_attempts').select('id', { count: 'exact', head: true })
    .eq('user_id', user.id).gt('created_at', since)
  if (error || count === null) throw new Error(error?.message ?? 'Comptage impossible')
  if (count > MAX_ATTEMPTS) throw new Refused(`Trop d’essais. Réessaie dans ${WINDOW_MIN} minutes.`, 429)

  const check = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { autoRefreshToken: false, persistSession: false } })
  const { data, error: bad } = await check.auth.signInWithPassword({ email: user.email, password })
  if (bad || data.user?.id !== user.id) {
    if (bad && bad.code !== 'invalid_credentials') throw new Refused('Vérification impossible pour le moment, réessaie.', 503)
    throw new Refused('Mot de passe du compte incorrect.', 403)
  }
  await check.auth.signOut({ scope: 'local' }) // ne ferme que la session ouverte pour cette vérification
  ok(await admin.from('vault_attempts').delete().eq('id', attempt.id)) // seuls les essais ratés comptent
}
