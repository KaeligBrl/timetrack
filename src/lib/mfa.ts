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
  return !error && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2'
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
  const { data } = await db.auth.mfa.listFactors()
  for (const f of data?.all ?? []) if (f.factor_type === 'webauthn') await db.auth.mfa.unenroll({ factorId: f.id })
  const { error } = await db.auth.mfa.unenroll({ factorId: id })
  if (error) fail(error)
  forgetDevice()
  await db.auth.refreshSession()
}

// --- Face ID / Touch ID / Windows Hello à la place du code, appareil par appareil ---
// La clé reste dans l'appareil ; Supabase vérifie la signature et donne le même niveau (aal2) que le code.
const DEVICE_KEY = 'shebapp_mfa_device'
const rp = () => ({ rpId: location.hostname, rpOrigins: [location.origin] })

/** Nom affiché selon l'appareil. */
export function deviceName(): string {
  const ua = navigator.userAgent
  if (/windows/i.test(ua)) return 'Windows Hello'
  if (/iphone|ipad/i.test(ua) || (/mac/i.test(ua) && navigator.maxTouchPoints > 1)) return 'Face ID'
  if (/mac/i.test(ua)) return 'Touch ID'
  return 'le déverrouillage de l’appareil'
}

/** Faux dans l'app Mac (sa fenêtre ne gère pas ce type de clé) et sur un appareil sans capteur. */
export async function deviceAvailable(): Promise<boolean> {
  if (location.protocol === 'tauri:') return false
  try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable() } catch { return false }
}

/** Clé enregistrée sur CET appareil (encore valable côté serveur), ou null. */
export async function deviceFactor(db: Auth): Promise<string | null> {
  let id: string | null = null
  try { id = localStorage.getItem(DEVICE_KEY) } catch { /* stockage bloqué */ }
  if (!id) return null
  const { data } = await db.auth.mfa.listFactors()
  return data?.all.some((f) => f.id === id && f.factor_type === 'webauthn' && f.status === 'verified') ? id : null
}

function webauthnFail(e: { message: string; name?: string }): never {
  if (/notallowed|abort|cancel/i.test(`${e.name ?? ''} ${e.message}`)) throw new Error(`${deviceName()} annulé ou expiré.`)
  if (/webauthn.*(disabled|not enabled)|not.*enabled/i.test(e.message)) throw new Error('Cette option n’est pas encore activée sur le serveur (WebAuthn dans Supabase).')
  fail(e)
}

/** Ajoute cet appareil (la session doit déjà être validée par le code). */
export async function enrollDevice(db: Auth): Promise<void> {
  const { data, error } = await db.auth.mfa.webauthn.register({ friendlyName: `${deviceName()} ${new Date().toLocaleDateString('fr-FR')} ${Date.now() % 10000}`, webauthn: rp() })
  if (error) webauthnFail(error)
  const id = (data as { factorId?: string; id?: string } | null)?.factorId
  const list = await db.auth.mfa.listFactors()
  const mine = id ?? list.data?.all.filter((f) => f.factor_type === 'webauthn' && f.status === 'verified').sort((a, b) => b.created_at.localeCompare(a.created_at))[0]?.id
  if (mine) try { localStorage.setItem(DEVICE_KEY, mine) } catch { /* stockage bloqué */ }
}

/** Valide la connexion avec le visage ou l'empreinte. */
export async function verifyDevice(db: Auth, factorId: string): Promise<void> {
  const { error } = await db.auth.mfa.webauthn.authenticate({ factorId, webauthn: rp() })
  if (error) webauthnFail(error)
}

/** Retire cet appareil. */
export async function removeDevice(db: Auth, factorId: string): Promise<void> {
  const { error } = await db.auth.mfa.unenroll({ factorId })
  if (error) fail(error)
  forgetDevice()
}

function forgetDevice() { try { localStorage.removeItem(DEVICE_KEY) } catch { /* stockage bloqué */ } }
