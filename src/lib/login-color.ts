import { createHmac } from 'node:crypto'
import { createAdminClient } from '@/lib/supabase/admin'

// Serveur uniquement. Couleur de repli pour un e-mail : toujours la même, vive, et imprévisible sans le secret.
// Un e-mail inconnu reçoit donc aussi une couleur : la réponse ne dit jamais si un compte existe.
export function fallbackColor(email: string, secret: string): string {
  const h = createHmac('sha256', secret).update(`login-color:${email}`).digest()
  const hue = h.readUInt16BE(0) % 360, s = 0.55 + (h[2] / 255) * 0.4, l = 0.34 + (h[3] / 255) * 0.16
  const a = s * Math.min(l, 1 - l)
  const part = (n: number) => { const k = (n + hue / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0') }
  return `#${part(0)}${part(8)}${part(4)}`.toUpperCase()
}

/** Couleur choisie par ce compte, sinon la couleur de repli. `email` en minuscules. */
export async function loginColor(email: string): Promise<string> {
  const { data } = await createAdminClient().from('profiles').select('color').eq('email', email).limit(1)
  const chosen = (data?.[0]?.color as string | null | undefined)?.match(/^#?([0-9a-f]{6})$/i)
  const other = fallbackColor(email, process.env.SUPABASE_SERVICE_ROLE_KEY!)
  return chosen ? `#${chosen[1].toUpperCase()}` : other
}
