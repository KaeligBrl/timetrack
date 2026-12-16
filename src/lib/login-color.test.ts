import { beforeEach, expect, it, vi } from 'vitest'
import { colorFor, rememberColors } from './login-color'

const store = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) })
beforeEach(() => store.clear())

it('retient la couleur par compte, sans l’e-mail en clair', async () => {
  await rememberColors([{ email: 'A@b.fr', color: '#ff0000' }, { email: 'c@d.fr', color: '#00ff00' }, { email: 'sans@d.fr', color: null }, { email: null, color: '#00ff00' }])
  expect([await colorFor(' a@B.fr '), await colorFor('c@d.fr'), await colorFor('x@y.fr'), await colorFor('')]).toEqual(['#ff0000', '#00ff00', null, null])
  expect([...store.values()].join()).not.toContain('b.fr')
  await rememberColors([{ email: 'c@d.fr', color: '#00ff00' }]); expect(await colorFor('a@b.fr')).toBeNull() // compte supprimé
})
it('ignore une valeur abîmée', async () => {
  await rememberColors([{ email: 'a@b.fr', color: 'red; }' }]); expect(await colorFor('a@b.fr')).toBeNull()
  store.set('shebapp_login_colors', '['); expect(await colorFor('a@b.fr')).toBeNull()
})
