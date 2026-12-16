import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { createHash, createSign, generateKeyPairSync } from 'node:crypto'
import { loginMessage, PASSKEY_COOKIE } from '@/lib/passkey-login'
import { touchMessage } from '@/lib/vault'

type Row = Record<string, unknown>
const SITE = 'https://bantime.vercel.app'
const h = vi.hoisted(() => ({ db: {} as Record<string, Record<string, unknown>[]>, jar: new Map<string, string>(), verifyOtp: vi.fn(), signOut: vi.fn(), generateLink: vi.fn() }))

function from(table: string) {
  const rows = (h.db[table] ??= [])
  let op = 'select', payload: Row = {}, single = false, head = false
  const tests: ((r: Row) => boolean)[] = []
  const run = () => {
    const hit = rows.filter((r) => tests.every((t) => t(r)))
    if (op === 'insert') { const row = { id: crypto.randomUUID(), created_at: new Date().toISOString(), ...payload }; rows.push(row); return { data: single ? row : null, error: null } }
    if (op === 'update') hit.forEach((r) => Object.assign(r, payload))
    if (op === 'delete') h.db[table] = rows.filter((r) => !hit.includes(r))
    return { data: single ? hit[0] ?? null : hit, count: head ? hit.length : null, error: null }
  }
  const q: Row = {}
  Object.assign(q, {
    select: (_: string, o?: { head?: boolean }) => { head = !!o?.head; return q }, insert: (p: Row) => { op = 'insert'; payload = p; return q }, update: (p: Row) => { op = 'update'; payload = p; return q }, delete: () => { op = 'delete'; return q },
    eq: (k: string, v: unknown) => { tests.push((r) => r[k] === v); return q }, gt: (k: string, v: string) => { tests.push((r) => String(r[k]) > v); return q }, lt: (k: string, v: string) => { tests.push((r) => String(r[k]) < v); return q },
    order: () => q, single: () => { single = true; return q }, maybeSingle: () => { single = true; return q }, then: (res: (v: unknown) => unknown) => res(run()),
  })
  return q
}
const person = (id: string) => ({ id, email: `${id}@b.fr` })
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (k: string) => (h.jar.has(k) ? { value: h.jar.get(k) } : undefined), set: (k: string, v: string) => h.jar.set(k, v), delete: (k: string) => h.jar.delete(k) }) }))
vi.mock('@/lib/supabase/server', () => ({ createServerClient: async () => ({ auth: { verifyOtp: h.verifyOtp, signOut: h.signOut } }) }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from, auth: {
  getUser: async (t: string) => (t ? { data: { user: person(t) }, error: null } : { data: { user: null }, error: {} }),
  admin: { getUserById: async (id: string) => ({ data: { user: person(id) }, error: null }), generateLink: h.generateLink },
} }) }))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: { signInWithPassword: async ({ email, password }: { email: string; password: string }) => (password === 'bon' ? { data: { user: { id: email.split('@')[0] } }, error: null } : { data: { user: null }, error: { code: 'invalid_credentials' } }), signOut: async () => ({}) } }) }))
import { POST } from './route'

const call = async (body: Row, token = '', origin: string | null = SITE) => {
  const res = await POST(new NextRequest(`${SITE}/api/passkey`, { method: 'POST', headers: { host: 'bantime.vercel.app', ...(origin ? { origin } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) }))
  return { status: res.status, body: await res.json() }
}
const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const spki = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url')
const sha = (b: string | Buffer) => createHash('sha256').update(b).digest()
const answer = (text: string, o: { origin?: string; flags?: number } = {}) => {
  const client = Buffer.from(JSON.stringify({ type: 'webauthn.get', challenge: Buffer.from(text).toString('base64url'), origin: o.origin ?? SITE }))
  const auth = Buffer.concat([sha('bantime.vercel.app'), Buffer.from([o.flags ?? 5, 0, 0, 0, 0])])
  return { client_data: client.toString('base64url'), authenticator_data: auth.toString('base64url'), signature: createSign('sha256').update(Buffer.concat([auth, sha(client)])).sign(privateKey, 'base64url') }
}
const KEY = 'cle-de-test-0123456789'
const add = (o: Row = {}, token = 'u1') => call({ action: 'add', credential: KEY, public_key: spki, label: 'Chrome', account_password: 'bon', ...o }, token)
const login = async (make: (c: string) => Row) => { const c = (await call({ action: 'challenge' })).body.challenge as string; const body = { action: 'login', challenge: c, ...make(c) }; return { body, res: await call(body) } }

beforeEach(() => {
  h.db = {}; h.jar.clear(); h.signOut.mockReset()
  h.generateLink.mockReset().mockImplementation(async ({ email }: { email: string }) => ({ data: { user: person(email.split('@')[0]), properties: { hashed_token: `h-${email}` } }, error: null }))
  h.verifyOtp.mockReset().mockImplementation(async ({ token_hash }: { token_hash: string }) => ({ data: { user: person(token_hash.slice(2).split('@')[0]), session: {} }, error: null }))
})

describe('/api/passkey', () => {
  it('activer exige une session, le bon mot de passe et une vraie clé', async () => {
    expect((await add({}, '')).status).toBe(401)
    expect((await add({ account_password: 'faux' })).status).toBe(403)
    expect((await add({ public_key: 'abc' })).status).toBe(400)
    expect(h.db.login_passkeys ?? []).toHaveLength(0); expect(h.jar.size).toBe(0)
  })
  it('ouvre la session de la bonne personne, une seule fois par défi, sans rien renvoyer de secret', async () => {
    await add(); const { body, res } = await login((c) => answer(loginMessage(c)))
    expect(res).toEqual({ status: 200, body: { success: true } })
    expect(h.verifyOtp).toHaveBeenCalledWith({ type: 'magiclink', token_hash: 'h-u1@b.fr' })
    expect((await call(body)).status).toBe(403); expect(h.verifyOtp).toHaveBeenCalledTimes(1)
  })
  it('refuse toute réponse trafiquée, et une signature faite pour le coffre', async () => {
    await add(); const no = async (make: (c: string) => Row) => expect((await login(make)).res.status).toBe(403)
    await no(() => answer(loginMessage('autre')))
    await no((c) => answer(loginMessage(c), { origin: 'https://pirate.fr' }))
    await no((c) => answer(loginMessage(c), { flags: 1 })) // présence sans empreinte ni code
    await no((c) => ({ ...answer(loginMessage(c)), signature: answer('autre').signature }))
    await no((c) => answer(touchMessage(c, 'x')))
    await no(() => ({}))
    expect(h.generateLink).not.toHaveBeenCalled(); expect(h.verifyOtp).not.toHaveBeenCalled()
  })
  it('refuse un défi expiré ou celui d’un autre appareil', async () => {
    await add(); let c = (await call({ action: 'challenge' })).body.challenge as string
    h.db.login_challenges[0].expires_at = '2020-01-01T00:00:00Z'
    expect((await call({ action: 'login', challenge: c, ...answer(loginMessage(c)) })).status).toBe(403)
    c = (await call({ action: 'challenge' })).body.challenge as string; h.db.login_challenges[0].passkey_id = 'autre'
    expect((await call({ action: 'login', challenge: c, ...answer(loginMessage(c)) })).status).toBe(403)
    expect(h.verifyOtp).not.toHaveBeenCalled()
  })
  it('refuse un autre site', async () => {
    await add()
    for (const o of ['https://pirate.fr', 'null', null]) expect((await call({ action: 'challenge' }, '', o)).status).toBe(403)
  })
  it('ferme la session si ce n’est pas la bonne personne', async () => {
    await add(); h.verifyOtp.mockResolvedValue({ data: { user: person('u2'), session: {} }, error: null })
    expect((await login((c) => answer(loginMessage(c)))).res.status).toBe(403); expect(h.signOut).toHaveBeenCalled()
  })
  it('appareil retiré : plus de connexion ; on ne retire pas celui d’un autre', async () => {
    await add(); const id = h.db.login_passkeys[0].id
    await call({ action: 'remove', id }, 'u2'); expect(h.db.login_passkeys).toHaveLength(1)
    expect((await call({ action: 'list' }, 'u2')).body.devices).toEqual([])
    const mine = (await call({ action: 'list' }, 'u1')).body.devices
    expect(mine[0]).toMatchObject({ label: 'Chrome', current: true }); expect(JSON.stringify(mine)).not.toContain(KEY)
    await call({ action: 'remove', id }, 'u1'); expect(h.jar.size).toBe(0)
    h.jar.set(PASSKEY_COOKIE, KEY); expect((await call({ action: 'challenge' })).status).toBe(403); expect(h.jar.size).toBe(0)
  })
  it('bloque au 6e mauvais mot de passe', async () => {
    for (let i = 0; i < 5; i++) expect((await add({ account_password: 'faux' })).status).toBe(403)
    expect((await add()).status).toBe(429)
  })
})
