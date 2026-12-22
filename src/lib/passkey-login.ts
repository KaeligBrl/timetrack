// Connexion au site avec Touch ID ou Windows Hello. La clé est différente de celle du coffre.
import { createPasskey, passkeyName, signWithPasskey } from './passkey'

/** Indique au navigateur quelle clé utiliser ; ne permet pas de se connecter à lui seul. */
export const PASSKEY_COOKIE = 'shebapp_login_key'
/** Texte signé par l'appareil : une signature faite pour le coffre ne peut pas servir ici, ni l'inverse. */
export const loginMessage = (challenge: string) => `shebapp-login:${challenge}`

export type LoginDevice = { id: string; label: string; created_at: string; last_used_at: string | null; current: boolean }

export async function passkeyCall<T>(body: Record<string, unknown>, token?: string): Promise<T> {
  const res = await fetch('/api/passkey', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.error) throw new Error(data.error ?? `Erreur ${res.status}`)
  return data as T
}

export async function loginWithPasskey(): Promise<void> {
  const { challenge, credential } = await passkeyCall<{ challenge: string; credential: string }>({ action: 'challenge' })
  await passkeyCall({ action: 'login', challenge, ...(await signWithPasskey(credential, loginMessage(challenge))) })
}

/** Après le mot de passe : Face ID / Touch ID / Windows Hello à la place du code à 6 chiffres. */
export async function verifyWithPasskey(token: string): Promise<void> {
  const { challenge, credential } = await passkeyCall<{ challenge: string; credential: string }>({ action: 'challenge' })
  await passkeyCall({ action: 'verify', challenge, ...(await signWithPasskey(credential, loginMessage(challenge))) }, token)
}

/** Active cet appareil ; le serveur vérifie le mot de passe du compte avant d’enregistrer la clé. */
export async function addLoginPasskey(token: string, user: { id: string; email: string }, accountPassword: string): Promise<void> {
  const { credential, publicKey } = await createPasskey(`connexion:${user.id}`, `${user.email} (connexion)`)
  const ua = navigator.userAgent
  const browser = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'Navigateur'
  await passkeyCall({ action: 'add', credential, public_key: publicKey, label: `${browser}, ${passkeyName()}`, account_password: accountPassword }, token)
}
