import { beforeEach, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
const rows: Record<string, string | null> = { 'a@b.fr': '#0042aa', 'sans@b.fr': null }
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from: () => ({ select: () => ({ eq: (_: string, e: string) => ({ limit: async () => ({ data: e in rows ? [{ color: rows[e] }] : [] }) }) }) }) }) }))
import { POST } from './route'
const ask = async (email: unknown) => (await (await POST(new NextRequest('http://x/api/login-color', { method: 'POST', body: JSON.stringify({ email }) }))).json())
beforeEach(() => { process.env.SUPABASE_SERVICE_ROLE_KEY = 'secret-de-test' })

it('couleur du compte, sans tenir compte des majuscules', async () => { expect(await ask(' A@b.FR ')).toEqual({ color: '#0042AA' }) })
it('compte sans couleur et e-mail inconnu : même forme de réponse, stable', async () => {
  for (const e of ['sans@b.fr', 'inconnu@b.fr']) {
    const r = await ask(e); expect(Object.keys(r)).toEqual(['color']); expect(r.color).toMatch(/^#[0-9A-F]{6}$/); expect(await ask(e)).toEqual(r)
  }
  expect((await ask('x1@b.fr')).color).not.toBe((await ask('x2@b.fr')).color)
})
it('e-mail incomplet : rien', async () => { for (const e of ['', 'a@b', 'abc', 12, null]) expect(await ask(e)).toEqual({ color: null }) })
