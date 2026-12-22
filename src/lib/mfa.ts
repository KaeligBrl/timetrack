import type { SupabaseClient } from '@supabase/supabase-js'
// Double authentification (code à 6 chiffres). Copie identique dans desktop-windows.

type Auth = Pick<SupabaseClient, 'auth'>
export const cleanCode = (s: string) => s.replace(/\D/g, '').slice(0, 6)

function fail(e: { message: string; code?: string }): never {
  if (e.code === 'mfa_verification_failed' || /invalid totp/i.test(e.message)) throw new Error('Code incorrect ou expiré, réessaie.')
  if (/rate limit/i.test(e.message)) throw new Error('Trop d’essais, patiente une minute.')
  throw new Error(e.message)
}

/** Vrai si la session doit encore saisir son code. */
export async function needsCode(db: Auth): Promise<boolean> {
  const { data, error } = await db.auth.mfa.getAuthenticatorAssuranceLevel()
  if (error || data.nextLevel !== 'aal2' || data.currentLevel === 'aal2') return false
  // Session validée par Face ID / Touch ID / Windows Hello ? (la base répond, refuse sinon)
  const ok = await (db as unknown as { rpc: (f: string) => PromiseLike<{ data: unknown }> }).rpc('mfa_ok')
  return ok.data !== true
}

/** Identifiant de la double authentification active, ou null. */
export async function activeFactor(db: Auth): Promise<string | null> {
  const { data, error } = await db.auth.mfa.listFactors()
  if (error) fail(error)
  return data.totp[0]?.id ?? null
}

export async function verifyCode(db: Auth, code: string, factorId?: string): Promise<void> {
  const id = factorId ?? (await activeFactor(db))
  if (!id) throw new Error('Double authentification introuvable, reconnecte-toi.')
  const { error } = await db.auth.mfa.challengeAndVerify({ factorId: id, code: cleanCode(code) })
  if (error) fail(error)
}

/** Prépare l'activation : QR code et clé à saisir à la main. Efface d'abord les essais abandonnés. */
export async function startEnroll(db: Auth): Promise<{ id: string; qr: string; secret: string }> {
  const { data: list, error: e1 } = await db.auth.mfa.listFactors()
  if (e1) fail(e1)
  for (const f of list.all) if (f.status === 'unverified') await db.auth.mfa.unenroll({ factorId: f.id })
  const { data, error } = await db.auth.mfa.enroll({ factorType: 'totp', issuer: 'Sheb’app', friendlyName: `Sheb’app ${Date.now()}` })
  if (error) fail(error)
  return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret }
}

/** Désactive ; le code est redemandé pour qu'une session laissée ouverte ne suffise pas. */
export async function disableMfa(db: Auth, code: string): Promise<void> {
  const id = await activeFactor(db)
  if (!id) return
  await verifyCode(db, code, id)
  const { error } = await db.auth.mfa.unenroll({ factorId: id })
  if (error) fail(error)
  await db.auth.refreshSession()
}
