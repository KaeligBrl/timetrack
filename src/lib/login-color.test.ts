import { beforeEach, expect, it, vi } from 'vitest'
import { colorFor, rememberColor } from './login-color'

const store = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) })
beforeEach(() => store.clear())

it('retient la couleur par compte, sans l’e-mail en clair', async () => {
  await rememberColor('A@b.fr', '#ff0000'); await rememberColor('c@d.fr', '#00ff00')
  expect([await colorFor(' a@B.fr '), await colorFor('c@d.fr'), await colorFor('x@y.fr'), await colorFor('')]).toEqual(['#ff0000', '#00ff00', null, null])
  expect([...store.values()].join()).not.toContain('b.fr')
  await rememberColor('a@b.fr', null); expect(await colorFor('a@b.fr')).toBeNull()
})
it('ignore une valeur abîmée', async () => {
  await rememberColor('a@b.fr', 'red; }'); expect(await colorFor('a@b.fr')).toBeNull()
  store.set('shebapp_login_colors', '['); expect(await colorFor('a@b.fr')).toBeNull()
})
