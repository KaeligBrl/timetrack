// Couleur du compte sur l'écran de connexion. Copie identique dans desktop-windows.
// Retenues sur cet appareil dès qu'un membre de l'équipe s'y connecte : le serveur ne dit jamais à un inconnu si un e-mail a un compte.
const KEY = 'shebapp_login_colors'
const isColor = (c: unknown): c is string => typeof c === 'string' && /^#?[0-9a-f]{6}$/i.test(c)

function read(): Record<string, string> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as unknown
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, string>) : {}
  } catch { return {} }
}
/** L'e-mail n'est pas gardé en clair sur l'appareil. */
async function keyOf(email: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email.trim().toLowerCase()))
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export type Person = { email: string | null; color: string | null }
/** Dès qu'un membre est connecté : couleurs de toute l'équipe. Remplace la liste, donc oublie les comptes supprimés. */
export async function rememberColors(team: Person[]): Promise<void> {
  try {
    const all: Record<string, string> = {}
    for (const p of team) if (p.email && isColor(p.color)) all[await keyOf(p.email)] = p.color
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch { /* stockage refusé : couleur par défaut */ }
}
export async function colorFor(email: string): Promise<string | null> {
  if (!email.includes('@')) return null
  try { const c = read()[await keyOf(email)]; return isColor(c) ? c : null } catch { return null }
}
