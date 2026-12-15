import { randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { decrypt, encrypt, vaultKey } from './vault-crypto'
import { cleanUrl, searchCredentials, type Credential } from './vault'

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
  it('recherche sans accents', () => {
    const items = [{ client_name: 'Élan', label: 'FTP' }, { client_name: 'Breizh', label: 'WordPress' }].map((x, i) => ({ id: String(i), login_url: '', username: '', updated_at: '', ...x })) as Credential[]
    expect(searchCredentials(items, 'elan ftp').map((x) => x.client_name)).toEqual(['Élan'])
    expect(searchCredentials(items, '').map((x) => x.client_name)).toEqual(['Breizh', 'Élan'])
  })
})
