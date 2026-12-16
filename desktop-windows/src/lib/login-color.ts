// Couleur du compte sur l'écran de connexion. Copie identique dans desktop-windows.
// Retenue sur cet appareil après une connexion : le serveur ne dit jamais à un inconnu si un e-mail a un compte.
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

/** Après la connexion ; sans couleur choisie, oublie l'ancienne. */
export async function rememberColor(email: string, color: string | null): Promise<void> {
  try {
    const k = await keyOf(email), all = read()
    if (isColor(color)) all[k] = color
    else delete all[k]
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch { /* stockage refusé : couleur par défaut */ }
}
export async function colorFor(email: string): Promise<string | null> {
  if (!email.includes('@')) return null
  try { const c = read()[await keyOf(email)]; return isColor(c) ? c : null } catch { return null }
}
