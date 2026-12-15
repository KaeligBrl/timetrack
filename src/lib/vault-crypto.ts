import { createCipheriv, createDecipheriv, createHash, createPublicKey, randomBytes, verify } from 'node:crypto'

// Serveur uniquement. Format : v1.<iv>.<tag>.<données>, en base64.
// Le contexte (id de la ligne + champ) est authentifié : un texte chiffré recopié sur une autre ligne est refusé.

export function vaultKey(raw = process.env.VAULT_KEY): Buffer {
  const key = Buffer.from((raw ?? '').trim(), 'base64')
  if (key.length !== 32) throw new Error('VAULT_KEY absente ou invalide')
  return key
}

export function encrypt(plain: string, context: string, key = vaultKey()): string {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key, iv)
  c.setAAD(Buffer.from(context))
  const data = Buffer.concat([c.update(plain, 'utf8'), c.final()])
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), data.toString('base64')].join('.')
}

export function decrypt(stored: string, context: string, key = vaultKey()): string {
  const [v, iv, tag, data] = stored.split('.')
  if (v !== 'v1' || !iv || !tag || data === undefined) throw new Error('Format chiffré inconnu')
  const d = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64'), { authTagLength: 16 })
  d.setAAD(Buffer.from(context))
  d.setAuthTag(Buffer.from(tag, 'base64'))
  return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8')
}

/** Clé publique P-256 envoyée par le Mac (point non compressé, 65 octets en base64). */
function touchKey(x963: string) {
  const b = Buffer.from(x963, 'base64')
  if (b.length !== 65 || b[0] !== 4) throw new Error('Clé Touch ID invalide')
  return createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: b.subarray(1, 33).toString('base64url'), y: b.subarray(33).toString('base64url') } })
}
export function isTouchKey(x963: string): boolean {
  try { touchKey(x963); return true } catch { return false }
}
export function verifyTouch(x963: string, text: string, signature: string): boolean {
  try { return verify('sha256', Buffer.from(text), touchKey(x963), Buffer.from(signature, 'base64')) } catch { return false }
}

// ── Touch ID du navigateur et Windows Hello (WebAuthn) ──
// Enregistré dans la même colonne que les clés Touch ID de l'app : « passkey|<adresse>|<clé publique> ».

/** Le site, et l'app Windows. Une clé créée sur une adresse ne vaut que pour elle. */
const ORIGINS = ['https://bantime.vercel.app', 'http://tauri.localhost', ...(process.env.NODE_ENV === 'development' ? ['http://localhost:3000'] : [])]

function passkeyKey(spki: string) {
  const k = createPublicKey({ key: Buffer.from(spki, 'base64url'), format: 'der', type: 'spki' })
  const d = k.asymmetricKeyDetails
  const good = k.asymmetricKeyType === 'ec' ? d?.namedCurve === 'prime256v1' : k.asymmetricKeyType === 'rsa' && (d?.modulusLength ?? 0) >= 2048
  if (!good) throw new Error('Type de clé refusé')
  return k
}
/** Valeur à enregistrer, ou null si l'adresse ou la clé est refusée. */
export function packPasskey(origin: string, spki: string): string | null {
  if (!ORIGINS.includes(origin)) return null
  try { passkeyKey(spki) } catch { return null }
  return `passkey|${origin}|${spki}`
}
export const isPasskey = (stored: string) => stored.startsWith('passkey|')

/** Vérifie la réponse du navigateur : bon défi, bonne adresse, personne vérifiée (empreinte, visage ou code), bonne signature. */
export function verifyPasskey(stored: string, expected: string, r: { signature: string; authenticatorData: string; clientData: string }): boolean {
  try {
    const [, origin, spki] = stored.split('|')
    if (!ORIGINS.includes(origin)) return false
    const clientData = Buffer.from(r.clientData, 'base64url'), auth = Buffer.from(r.authenticatorData, 'base64url')
    const c = JSON.parse(clientData.toString('utf8')) as Record<string, unknown>
    if (c.type !== 'webauthn.get' || c.origin !== origin || c.crossOrigin === true) return false
    if (c.challenge !== Buffer.from(expected).toString('base64url')) return false
    if (auth.length < 37 || !auth.subarray(0, 32).equals(createHash('sha256').update(new URL(origin).hostname).digest())) return false
    if ((auth[32] & 0b101) !== 0b101) return false // présente ET vérifiée
    return verify('sha256', Buffer.concat([auth, createHash('sha256').update(clientData).digest()]), passkeyKey(spki), Buffer.from(r.signature, 'base64url'))
  } catch { return false }
}
