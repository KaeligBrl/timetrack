// Types et petites règles du coffre. Copie identique dans desktop-windows.
/** Type de site ; '' = pas précisé. Un client peut avoir les deux, une ligne par site. */
export type SiteType = '' | 'vitrine' | 'ecommerce'
export const SITE_TYPES: { key: Exclude<SiteType, ''>; label: string }[] = [
  { key: 'vitrine', label: 'Site vitrine' },
  { key: 'ecommerce', label: 'E-commerce' },
]
export const siteTypeLabel = (t: string) => SITE_TYPES.find((x) => x.key === t)?.label ?? ''
export type Credential = { id: string; client_name: string; site_type: SiteType; login_url: string; username: string; admin_username: string; has_client: boolean; has_admin: boolean; updated_at: string }
export type CredentialInput = { id?: string; client_name: string; site_type: SiteType; login_url: string; username: string; password: string; admin_username: string; admin_password: string }
/** Chaque site a deux identifiants : celui du client et celui de l'équipe (admin). */
export type Kind = 'client' | 'admin'
export const KINDS: { key: Kind; label: string; user: 'username' | 'admin_username'; pass: 'password' | 'admin_password'; has: 'has_client' | 'has_admin' }[] = [
  { key: 'client', label: 'Identifiant client', user: 'username', pass: 'password', has: 'has_client' },
  { key: 'admin', label: 'Identifiant admin', user: 'admin_username', pass: 'admin_password', has: 'has_admin' },
]
export type VaultList = { access: boolean; is_manager: boolean; items: Credential[]; devices: string[] }
export type VaultPerson = { id: string; name: string; member: boolean; is_manager: boolean }
export type VaultTeam = { people: VaultPerson[] }

export type VaultEvent = { id: number; user_name: string; action: string; target: string; created_at: string }
export const EVENT_LABELS: Record<string, string> = {
  mail: 'a préparé un e-mail avec le mot de passe de', reveal: 'a vu le mot de passe de', reveal_touch: 'a vu (Touch ID ou Windows Hello) le mot de passe de', create: 'a ajouté', update: 'a modifié', delete: 'a supprimé',
  add_member: 'a donné l’accès à', remove_member: 'a retiré l’accès à',
}

/** Texte signé par l'appareil : lié à un seul défi et à un seul identifiant. */
export const touchMessage = (challenge: string, credentialId: string) => `shebapp-vault:reveal:${challenge}:${credentialId}`
/** Texte signé pour ouvrir la page : différent, il ne peut donc pas servir à voir un mot de passe. */
export const unlockMessage = (challenge: string) => `shebapp-vault:unlock:${challenge}`

/** Adresse http(s) normalisée ; '' si vide ; null si refusée (javascript:, etc.). */
export function cleanUrl(raw: string): string | null {
  const s = raw.trim()
  if (!s) return ''
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^[^/]+:\d+(\/|$)/.test(s) ? s : `https://${s}`)
    return (u.protocol === 'https:' || u.protocol === 'http:') && u.hostname ? u.href : null
  } catch { return null }
}

const compareClients = (a: string, b: string) => a.trim().localeCompare(b.trim(), 'fr', { sensitivity: 'base' })
export const sameClient = (a: string, b: string) => compareClients(a, b) === 0

/** Type proposé pour un site de plus : celui que le client n'a pas encore. */
export const nextSiteType = (items: Credential[], client: string): SiteType =>
  SITE_TYPES.find((t) => !items.some((i) => i.site_type === t.key && sameClient(i.client_name, client)))?.key ?? ''

/** E-mail au client avec ses accès : identifiant client seulement, jamais l'admin. Pas de mot de passe dans l'objet. */
export function accessMail(c: Credential, password: string): { subject: string; body: string; url: string } {
  const site = c.site_type === 'vitrine' ? 'site vitrine' : c.site_type === 'ecommerce' ? 'site e-commerce' : 'site'
  const subject = `Vos accès à votre ${site} - ${c.client_name.trim()}`
  const body = [
    'Bonjour,', '', `Voici vos accès à votre ${site} :`, '',
    ...(c.login_url ? [`Adresse de connexion : ${c.login_url}`] : []), ...(c.username ? [`Identifiant : ${c.username}`] : []), `Mot de passe : ${password}`, '',
    'Par sécurité, nous vous conseillons de changer ce mot de passe dès votre première connexion, puis de supprimer cet e-mail.', '', 'Bien cordialement,',
  ].join('\r\n')
  return { subject, body, url: `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` }
}

/** Colonnes triables du tableau. */
export type VaultCol = 'client' | 'type' | 'url' | 'username' | 'admin_username'
export const VAULT_COLS: [VaultCol, string][] = [['client', 'Client'], ['type', 'Type de site'], ['url', 'URL'], ...KINDS.map((k): [VaultCol, string] => [k.user, k.label])]
/** Valeur de tri ; type : vitrine puis e-commerce, non précisé en dernier. */
export function vaultSortValue(c: Credential, col: VaultCol): string | number | null {
  if (col === 'client') return c.client_name.trim()
  if (col === 'type') return SITE_TYPES.findIndex((t) => t.key === c.site_type) + 1 || null
  if (col === 'url') return c.login_url.replace(/^https?:\/\/(www\.)?/i, '')
  return c[col]
}

/** Recherche sans accents ni majuscules, puis tri par client (vitrine avant e-commerce). */
export function searchCredentials(items: Credential[], q: string): Credential[] {
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const words = norm(q).split(/\s+/).filter(Boolean)
  const rank = (i: Credential) => { const n = SITE_TYPES.findIndex((t) => t.key === i.site_type); return n < 0 ? SITE_TYPES.length : n }
  return items
    .filter((i) => { const t = norm(`${i.client_name} ${siteTypeLabel(i.site_type)} ${i.login_url} ${i.username} ${i.admin_username}`); return words.every((w) => t.includes(w)) })
    .sort((a, b) => compareClients(a.client_name, b.client_name) || rank(a) - rank(b) || a.login_url.localeCompare(b.login_url))
}
