import { createHmac } from 'node:crypto'

// Serveur uniquement. Couleur de repli pour un e-mail : toujours la même, vive, et imprévisible sans le secret.
// Un e-mail inconnu reçoit donc aussi une couleur : la réponse ne dit jamais si un compte existe.
export function fallbackColor(email: string, secret: string): string {
  const h = createHmac('sha256', secret).update(`login-color:${email}`).digest()
  const hue = h.readUInt16BE(0) % 360, s = 0.55 + (h[2] / 255) * 0.4, l = 0.34 + (h[3] / 255) * 0.16
  const a = s * Math.min(l, 1 - l)
  const part = (n: number) => { const k = (n + hue / 30) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0') }
  return `#${part(0)}${part(8)}${part(4)}`.toUpperCase()
}
