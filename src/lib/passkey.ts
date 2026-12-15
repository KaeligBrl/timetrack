// Touch ID sur le site, Windows Hello sur le site et dans l'app Windows (norme WebAuthn). Copie identique dans desktop-windows.
import { touchMessage, type Kind } from './vault'

type Call = <T>(body: Record<string, unknown>) => Promise<T>
// Le navigateur garde la clé privée ; ici, seulement de quoi la retrouver.
type Saved = { device_id: string; credential: string }

const b64url = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const storageKey = (uid: string) => `shebapp_passkey_${uid}`

export const passkeyName = () => (/windows/i.test(navigator.userAgent) ? 'Windows Hello' : /mac|iphone|ipad/i.test(navigator.userAgent) ? 'Touch ID' : 'le déverrouillage de l’appareil')

export async function passkeyAvailable(): Promise<boolean> {
  try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable() } catch { return false }
}

export function savedPasskey(uid: string, devices: string[]): Saved | null {
  try {
    const s = JSON.parse(localStorage.getItem(storageKey(uid)) ?? 'null') as Saved | null
    return s && devices.includes(s.device_id) ? s : null
  } catch { return null }
}

function explain(e: unknown): never {
  if (e instanceof DOMException && ['NotAllowedError', 'AbortError'].includes(e.name)) throw new Error(`${passkeyName()} annulé ou expiré.`)
  throw e
}

export async function enablePasskey(call: Call, user: { id: string; email: string }, accountPassword: string): Promise<void> {
  const cred = (await navigator.credentials.create({ publicKey: {
    rp: { name: 'Sheb’app', id: location.hostname },
    user: { id: new TextEncoder().encode(user.id), name: user.email, displayName: user.email },
    challenge: crypto.getRandomValues(new Uint8Array(32)),
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required' },
    timeout: 60_000,
  } }).catch(explain)) as PublicKeyCredential | null
  const key = (cred?.response as AuthenticatorAttestationResponse | undefined)?.getPublicKey?.()
  if (!cred || !key) throw new Error(`Ce navigateur ne permet pas d’utiliser ${passkeyName()}.`)
  const { id } = await call<{ id: string }>({ action: 'add_device', passkey: b64url(key), origin: location.origin, account_password: accountPassword })
  localStorage.setItem(storageKey(user.id), JSON.stringify({ device_id: id, credential: cred.id }))
}

export async function revealWithPasskey(call: Call, saved: Saved, itemId: string, kind: Kind): Promise<string> {
  const ref = { id: itemId, device_id: saved.device_id }
  const { challenge } = await call<{ challenge: string }>({ action: 'touch_challenge', kind, ...ref })
  const cred = (await navigator.credentials.get({ publicKey: {
    rpId: location.hostname, userVerification: 'required', timeout: 60_000,
    challenge: new TextEncoder().encode(touchMessage(challenge, itemId)),
    allowCredentials: [{ type: 'public-key', id: bytes(saved.credential), transports: ['internal'] }],
  } }).catch(explain)) as PublicKeyCredential | null
  if (!cred) throw new Error(`${passkeyName()} annulé.`)
  const r = cred.response as AuthenticatorAssertionResponse
  return (await call<{ password: string }>({ action: 'touch_reveal', ...ref, challenge, signature: b64url(r.signature), authenticator_data: b64url(r.authenticatorData), client_data: b64url(r.clientDataJSON) })).password
}
