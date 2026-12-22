// Touch ID sur le site, Windows Hello sur le site et dans l'app Windows (norme WebAuthn). Copie identique dans desktop-windows.
import { touchMessage, unlockMessage, type Kind } from './vault'
import type { Unlocked } from './vault-lock'

type Call = <T>(body: Record<string, unknown>) => Promise<T>
// Le navigateur garde la clé privée ; ici, seulement de quoi la retrouver.
type Saved = { device_id: string; credential: string }

const b64url = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const storageKey = (uid: string) => `shebapp_passkey_${uid}`

export const passkeyName = () => (/windows/i.test(navigator.userAgent) ? 'Windows Hello' : /iphone|ipad/i.test(navigator.userAgent) || (/mac/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1) ? 'Face ID' : /mac/i.test(navigator.userAgent) ? 'Touch ID' : 'le déverrouillage de l’appareil')

export async function passkeyAvailable(): Promise<boolean> {
  try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable() } catch { return false }
}

/** `devices` null : liste pas encore reçue, on se fie à cet appareil (le serveur vérifie de toute façon). */
export function savedPasskey(uid: string, devices: string[] | null): Saved | null {
  try {
    const s = JSON.parse(localStorage.getItem(storageKey(uid)) ?? 'null') as Saved | null
    return s && (!devices || devices.includes(s.device_id)) ? s : null
  } catch { return null }
}

function explain(e: unknown): never {
  if (e instanceof DOMException && ['NotAllowedError', 'AbortError'].includes(e.name)) throw new Error(`${passkeyName()} annulé ou expiré.`)
  throw e
}

/** Crée une clé sur cet appareil. `handle` distingue coffre et connexion : le même remplacerait l'autre clé. */
export async function createPasskey(handle: string, name: string): Promise<{ credential: string; publicKey: string }> {
  const cred = (await navigator.credentials.create({ publicKey: {
    rp: { name: 'Sheb’app', id: location.hostname },
    user: { id: new TextEncoder().encode(handle), name, displayName: name },
    challenge: crypto.getRandomValues(new Uint8Array(32)),
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
    timeout: 60_000,
  } }).catch(explain)) as PublicKeyCredential | null
  const key = (cred?.response as AuthenticatorAttestationResponse | undefined)?.getPublicKey?.()
  if (!cred || !key) throw new Error(`Ce navigateur ne permet pas d’utiliser ${passkeyName()}.`)
  return { credential: cred.id, publicKey: b64url(key) }
}

/** Signe un texte après empreinte, visage ou code de l'appareil. */
export async function signWithPasskey(credential: string, text: string) {
  const cred = (await navigator.credentials.get({ publicKey: {
    rpId: location.hostname, userVerification: 'required', timeout: 60_000,
    challenge: new TextEncoder().encode(text),
    allowCredentials: [{ type: 'public-key', id: bytes(credential), transports: ['internal'] }],
  } }).catch(explain)) as PublicKeyCredential | null
  if (!cred) throw new Error(`${passkeyName()} annulé.`)
  const r = cred.response as AuthenticatorAssertionResponse
  return { signature: b64url(r.signature), authenticator_data: b64url(r.authenticatorData), client_data: b64url(r.clientDataJSON) }
}

export async function enablePasskey(call: Call, user: { id: string; email: string }, accountPassword: string): Promise<void> {
  const { credential, publicKey } = await createPasskey(user.id, user.email)
  const { id } = await call<{ id: string }>({ action: 'add_device', passkey: publicKey, origin: location.origin, account_password: accountPassword })
  localStorage.setItem(storageKey(user.id), JSON.stringify({ device_id: id, credential }))
}

export async function revealWithPasskey(call: Call, saved: Saved, itemId: string, kind: Kind, mail = false): Promise<string> {
  const ref = { id: itemId, device_id: saved.device_id }
  const { challenge } = await call<{ challenge: string }>({ action: 'touch_challenge', kind, ...ref })
  const signed = await signWithPasskey(saved.credential, touchMessage(challenge, itemId))
  return (await call<{ password: string }>({ action: 'touch_reveal', ...ref, challenge, mail, ...signed })).password
}

export async function unlockWithPasskey(call: Call, saved: Saved): Promise<Unlocked> {
  const { challenge } = await call<{ challenge: string }>({ action: 'unlock_challenge', device_id: saved.device_id })
  return call<Unlocked>({ action: 'unlock', device_id: saved.device_id, challenge, ...await signWithPasskey(saved.credential, unlockMessage(challenge)) })
}
