import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { decrypt, encrypt, vaultKey } from './vault-crypto'
import { sortRowsBy } from './todo'
import { accessLabel, accessMail, cleanUrl, nextSiteType, searchCredentials, siblingSite, vaultSortValue, type Credential } from './vault'

const key = randomBytes(32)
describe('chiffrement du coffre', () => {
  it('aller-retour, accents compris, et jamais deux fois le même résultat', () => {
    const a = encrypt('pä$$ wörd é🔑', 'x:password', key)
    expect(a).not.toContain('pä$$')
    expect(encrypt('pä$$ wörd é🔑', 'x:password', key)).not.toBe(a)
    expect(decrypt(a, 'x:password', key)).toBe('pä$$ wörd é🔑')
    expect(decrypt(encrypt('', 'x:username', key), 'x:username', key)).toBe('')
  })
  it('refuse une autre clé, une autre ligne ou un texte modifié', () => {
    const a = encrypt('secret', 'x:password', key)
    expect(() => decrypt(a, 'x:password', randomBytes(32))).toThrow()
    expect(() => decrypt(a, 'y:password', key)).toThrow()
    const p = a.split('.'); p[3] = Buffer.from('autre!').toString('base64')
    expect(() => decrypt(p.join('.'), 'x:password', key)).toThrow()
  })
  it('refuse une clé absente ou trop courte', () => {
    expect(() => vaultKey('')).toThrow()
    expect(() => vaultKey('abcd')).toThrow()
  })
})
describe('règles du coffre', () => {
  it('adresses : seulement http(s)', () => {
    expect(cleanUrl('site.fr/wp-admin')).toBe('https://site.fr/wp-admin')
    expect(cleanUrl('site.fr:8443/x')).toBe('https://site.fr:8443/x')
    expect(cleanUrl(' ')).toBe('')
    for (const bad of ['javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,x']) expect(cleanUrl(bad)).toBeNull()
  })
  it('un client avec vitrine et e-commerce : regroupés, recherchables, et le type manquant est proposé', () => {
    const items = [['Élan', 'ecommerce'], ['Breizh', 'ecommerce'], ['elan ', 'vitrine'], ['Élan', '']].map(([client_name, site_type], i) => ({ id: String(i), client_name, site_type, login_url: '', username: '', updated_at: '' })) as Credential[]
    expect(searchCredentials(items, '').map((x) => x.id)).toEqual(['1', '2', '0', '3'])
    expect(searchCredentials(items, 'elan commerce').map((x) => x.id)).toEqual(['0'])
    expect([nextSiteType(items, 'breizh'), nextSiteType(items, 'Élan'), nextSiteType(items, 'Neuf')]).toEqual(['vitrine', 'plateforme', 'vitrine'])
  })
  it('tri par type : vitrine, e-commerce, puis non précisé, dans les deux sens', () => {
    const items = [['1', ''], ['2', 'ecommerce'], ['3', 'vitrine'], ['4', 'ecommerce']].map(([id, site_type]) => ({ id, client_name: id, site_type, login_url: '', username: '', admin_username: '' })) as Credential[]
    const ids = (dir: 'asc' | 'desc') => sortRowsBy(items, { key: 'type', dir }, vaultSortValue).map((x) => x.id)
    expect([ids('asc'), ids('desc')]).toEqual([['3', '2', '4', '1'], ['2', '4', '3', '1']])
  })
  it('e-mail au client : accès complets, caractères spéciaux intacts, jamais l’admin ni le mot de passe dans l’objet', () => {
    const c = { client_name: 'Élan & Co', site_type: 'ecommerce', login_url: 'https://elan.fr/?a=1&b=2', username: 'cli', admin_username: 'root' } as Credential
    const m = accessMail(c, 'p&s#? %+é')
    expect(m.subject).toBe('Vos accès à votre site e-commerce - Élan & Co')
    const u = new URL(m.url); const q = Object.fromEntries(u.search.slice(1).split('&').map((x) => x.split('=').map(decodeURIComponent)))
    expect(q).toEqual({ subject: m.subject, body: m.body }); expect(u.pathname).toBe('')
    expect(q.body).toContain('Identifiant : cli\r\nMot de passe : p&s#? %+é\r\n'); expect(q.body).toContain('https://elan.fr/?a=1&b=2')
    expect(m.body).not.toContain('root'); expect(m.subject).not.toContain('p&s')
  })
  it('recherche sans accents', () => {
    const items = [{ client_name: 'Élan', login_url: 'ftp.elan.fr' }, { client_name: 'Breizh', login_url: '' }].map((x, i) => ({ id: String(i), username: '', updated_at: '', ...x })) as Credential[]
    expect(searchCredentials(items, 'elan ftp').map((x) => x.client_name)).toEqual(['Élan'])
    expect(searchCredentials(items, '').map((x) => x.client_name)).toEqual(['Breizh', 'Élan'])
  })
})

describe('plateformes', () => {
  const base = { id: '1', client_name: 'Élan', login_url: '', username: 'u', admin_username: '', has_client: true, has_admin: false, updated_at: '' }
  it('affiche le nom de la plateforme et l’utilise dans l’e-mail', () => {
    const c = { ...base, site_type: 'plateforme', platform: 'Instagram' } as Credential
    expect(accessLabel(c)).toBe('Instagram')
    expect(accessMail(c, 'x').subject).toBe('Vos accès à votre compte Instagram - Élan')
    expect(searchCredentials([c], 'insta')).toHaveLength(1)
  })
  it('propose une plateforme quand le client a déjà ses deux sites', () => {
    const items = [{ ...base, site_type: 'vitrine', platform: '' }, { ...base, site_type: 'ecommerce', platform: '' }] as Credential[]
    expect(nextSiteType(items, 'elan')).toBe('plateforme')
    expect(nextSiteType(items.slice(0, 1), 'elan')).toBe('ecommerce')
  })
  it('trie les plateformes après les sites, par nom', () => {
    const items = ([['plateforme', 'Instagram'], ['vitrine', ''], ['plateforme', 'Facebook']] as const).map(([site_type, platform], i) => ({ ...base, id: String(i), site_type, platform })) as Credential[]
    expect(sortRowsBy(items, { key: 'type', dir: 'asc' }, vaultSortValue).map(accessLabel)).toEqual(['Site vitrine', 'Facebook', 'Instagram'])
  })
})

describe('siblingSite', () => {
  const row = (id: string, site_type: 'vitrine' | 'ecommerce', login_url: string) => ({ id, client_name: 'Garage', site_type, login_url }) as unknown as Credential
  it("reprend l'adresse de l'autre site, sinon du même site, jamais vide", () => {
    expect(siblingSite([row('1', 'vitrine', 'a.fr')], 'garage', 'ecommerce')?.url).toBe('a.fr')
    expect(siblingSite([row('1', 'ecommerce', 'b.fr')], 'Garage', 'ecommerce')?.label).toContain('autre identifiant')
    expect(siblingSite([row('1', 'vitrine', '')], 'Garage', 'ecommerce')).toBeNull()
  })
})
