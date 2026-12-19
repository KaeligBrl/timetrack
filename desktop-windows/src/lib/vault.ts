// Types et petites règles du coffre. Copie identique dans desktop-windows.
/** Type d'accès ; '' = pas précisé. Un client peut en avoir plusieurs, une ligne chacun. Plateforme : Instagram, Facebook… nommée dans `platform`. */
export type SiteType = '' | 'vitrine' | 'ecommerce' | 'plateforme'
export const SITE_TYPES: { key: Exclude<SiteType, ''>; label: string }[] = [
  { key: 'vitrine', label: 'Site vitrine' },
  { key: 'ecommerce', label: 'E-commerce' },
  { key: 'plateforme', label: 'Autre plateforme' },
]
/** Propositions pour le nom de la plateforme ; tout autre nom est accepté. */
export const PLATFORMS = ['Instagram', 'Facebook', 'LinkedIn', 'TikTok', 'YouTube', 'Pinterest', 'X (Twitter)', 'Google Business Profile', 'Google Analytics', 'Google Search Console', 'Google Ads', 'Meta Business Suite', 'Mailchimp', 'Brevo', 'Canva', 'OVHcloud', 'o2switch', 'Hostinger', 'Ionos', 'Gandi', 'Shopify', 'Stripe', 'PayPal']
export const siteTypeLabel = (t: string) => SITE_TYPES.find((x) => x.key === t)?.label ?? ''
/** Ce qu'on affiche dans la colonne Type : le nom de la plateforme pour une plateforme. */
export const accessLabel = (c: { site_type?: string; platform?: string }) => c.site_type === 'plateforme' ? (c.platform?.trim() || 'Plateforme') : siteTypeLabel(c.site_type ?? '')
export type Credential = { id: string; client_name: string; site_type: SiteType; platform: string; login_url: string; username: string; admin_username: string; has_client: boolean; has_admin: boolean; updated_at: string }
export type CredentialInput = { id?: string; client_name: string; site_type: SiteType; platform: string; login_url: string; username: string; password: string; admin_username: string; admin_password: string }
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

/** Type proposé pour un accès de plus : le site que le client n'a pas encore, sinon une plateforme. */
export const nextSiteType = (items: Credential[], client: string): SiteType =>
  SITE_TYPES.find((t) => t.key !== 'plateforme' && !items.some((i) => i.site_type === t.key && sameClient(i.client_name, client)))?.key ?? 'plateforme'

/** Adresse déjà connue pour ce client : l'autre site (vitrine ↔ e-commerce) d'abord, sinon un autre identifiant du même site. */
export function siblingSite(items: Credential[], client: string, type: SiteType, id?: string): { label: string; url: string } | null {
  if (type === 'plateforme') return null
  const other = type === 'vitrine' ? 'ecommerce' : 'vitrine'
  const name = (t: SiteType) => t === 'vitrine' ? 'le site vitrine' : 'le site e-commerce'
  for (const t of [other, type] as SiteType[]) {
    const c = items.find((i) => i.id !== id && i.site_type === t && i.login_url.trim() && sameClient(i.client_name, client))
    if (c) return { label: t === type ? `l’autre identifiant ${t === 'vitrine' ? 'vitrine' : 'e-commerce'}` : name(t), url: c.login_url }
  }
  return null
}

/** E-mail au client avec ses accès : identifiant client seulement, jamais l'admin. Pas de mot de passe dans l'objet. */
export function accessMail(c: Credential, password: string): { subject: string; body: string; url: string } {
  const site = c.site_type === 'vitrine' ? 'site vitrine' : c.site_type === 'ecommerce' ? 'site e-commerce' : c.site_type === 'plateforme' ? `compte ${accessLabel(c)}` : 'site'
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
export const VAULT_COLS: [VaultCol, string][] = [['client', 'Client'], ['type', 'Type'], ['url', 'URL'], ...KINDS.map((k): [VaultCol, string] => [k.user, k.label])]
/** Valeur de tri ; type : vitrine, e-commerce, puis plateformes par nom ; non précisé en dernier. */
export function vaultSortValue(c: Credential, col: VaultCol): string | number | null {
  if (col === 'client') return c.client_name.trim()
  if (col === 'type') { const n = SITE_TYPES.findIndex((t) => t.key === c.site_type); return n < 0 ? null : `${n} ${c.site_type === 'plateforme' ? accessLabel(c) : ''}` }
  if (col === 'url') return c.login_url.replace(/^https?:\/\/(www\.)?/i, '')
  return c[col]
}

/** Recherche sans accents ni majuscules, puis tri par client (vitrine avant e-commerce). */
export function searchCredentials(items: Credential[], q: string): Credential[] {
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const words = norm(q).split(/\s+/).filter(Boolean)
  const rank = (i: Credential) => { const n = SITE_TYPES.findIndex((t) => t.key === i.site_type); return n < 0 ? SITE_TYPES.length : n }
  return items
    .filter((i) => { const t = norm(`${i.client_name} ${accessLabel(i)} ${i.login_url} ${i.username} ${i.admin_username}`); return words.every((w) => t.includes(w)) })
    .sort((a, b) => compareClients(a.client_name, b.client_name) || rank(a) - rank(b) || accessLabel(a).localeCompare(accessLabel(b), 'fr') || a.login_url.localeCompare(b.login_url))
}
