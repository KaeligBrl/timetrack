// Types et petites règles du coffre. Copie identique dans desktop-windows.
export type Credential = { id: string; client_name: string; login_url: string; username: string; updated_at: string }
export type CredentialInput = { id?: string; client_name: string; login_url: string; username: string; password: string }
export type VaultList = { access: boolean; is_manager: boolean; items: Credential[]; devices: string[] }
export type VaultPerson = { id: string; name: string; member: boolean; is_manager: boolean }
export type VaultTeam = { people: VaultPerson[] }

/** Texte signé par le Mac : lié à un seul défi et à un seul identifiant. */
export const touchMessage = (challenge: string, credentialId: string) => `shebapp-vault:reveal:${challenge}:${credentialId}`

/** Adresse http(s) normalisée ; '' si vide ; null si refusée (javascript:, etc.). */
export function cleanUrl(raw: string): string | null {
  const s = raw.trim()
  if (!s) return ''
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[^/]+:\d+(\/|$)/.test(s) ? s : `https://${s}`)
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname ? u.href : null
  } catch { return null }
}

/** Recherche sans accents ni majuscules, puis tri par client. */
export function searchCredentials(items: Credential[], q: string): Credential[] {
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const words = norm(q).split(/\s+/).filter(Boolean)
  return items
    .filter((i) => { const t = norm(`${i.client_name} ${i.login_url} ${i.username}`); return words.every((w) => t.includes(w)) })
    .sort((a, b) => a.client_name.localeCompare(b.client_name, 'fr') || a.login_url.localeCompare(b.login_url))
}
