import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { createHash, createSign, generateKeyPairSync } from 'node:crypto'
import { touchMessage, unlockMessage } from '@/lib/vault'

type Row = Record<string, unknown>
const h = vi.hoisted(() => ({ db: {} as Record<string, Record<string, unknown>[]>, signIn: vi.fn(), uid: 'u1' }))

/** Petite base en mémoire : seulement ce que la route utilise. */
function from(table: string) {
  const rows = (h.db[table] ??= [])
  let op = 'select', payload: Row = {}, single = false, head = false
  const tests: ((r: Row) => boolean)[] = []
  const run = () => {
    const hit = rows.filter((r) => tests.every((t) => t(r)))
    if (op === 'insert' || op === 'upsert') {
      const row = { id: rows.length + 1, created_at: new Date().toISOString(), ...payload }; rows.push(row)
      return { data: single ? row : null, error: null }
    }
    if (op === 'update') hit.forEach((r) => Object.assign(r, payload))
    if (op === 'delete') h.db[table] = h.db[table].filter((r) => !hit.includes(r))
    return { data: single ? hit[0] ?? null : hit.map((r) => ({ ...r })), count: head ? hit.length : null, error: null }
  }
  const q: Record<string, unknown> = {}
  Object.assign(q, {
    select: (_: string, o?: { head?: boolean }) => { head = !!o?.head; return q },
    insert: (p: Row) => { op = 'insert'; payload = ['vault_devices', 'vault_challenges'].includes(table) ? { id: crypto.randomUUID(), ...p } : p; return q }, upsert: (p: Row) => { op = 'upsert'; payload = p; return q },
    update: (p: Row) => { op = 'update'; payload = p; return q }, delete: () => { op = 'delete'; return q },
    eq: (k: string, v: unknown) => { tests.push((r) => r[k] === v); return q }, lt: (k: string, v: string) => { tests.push((r) => String(r[k]) < v); return q }, gt: (k: string, v: string) => { tests.push((r) => String(r[k]) > v); return q },
    order: () => q, limit: () => q, single: () => { single = true; return q }, maybeSingle: () => { single = true; return q },
    then: (res: (v: unknown) => unknown) => res(run()),
  })
  return q
}
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: () => ({ from, auth: { getUser: async (t: string) => (t.startsWith('x.') ? { data: { user: { id: h.uid, email: 'a@b.fr', factors: [{ status: 'verified' }] } }, error: null } : t === 'ok' ? { data: { user: { id: h.uid, email: 'a@b.fr' } }, error: null } : { data: { user: null }, error: { message: 'x' } }) } }) }))
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ auth: { signInWithPassword: h.signIn, signOut: async () => ({}) } }) }))
import { POST } from './route'

const sha256 = (t: string) => createHash('sha256').update(t).digest('hex')
const later = (ms = 60_000) => new Date(Date.now() + ms).toISOString()
/** Page déjà déverrouillée par défaut ; `unlock: undefined` = ancienne app. */
const call = async (data: Row, token = 'ok') => {
  const body = { unlock: `jeton-${h.uid}`, ...data }
  const res = await POST(new NextRequest('http://x/api/vault', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body) }))
  return { status: res.status, body: await res.json(), cache: res.headers.get('Cache-Control') }
}
const add = () => call({ action: 'save', client_name: 'Élan', login_url: 'elan.fr', username: 'admin', password: 'S3cret!' })

beforeEach(() => {
  process.env.VAULT_KEY = Buffer.alloc(32, 7).toString('base64')
  h.uid = 'u1'
  h.db = { vault_members: [{ user_id: 'u1', is_manager: true }, { user_id: 'u2', is_manager: false }], profiles: [{ id: 'u1', first_name: 'A' }, { id: 'u2', first_name: 'B' }, { id: 'u3', first_name: 'C' }],
    vault_unlocks: ['u1', 'u2'].map((u) => ({ token_hash: sha256(`jeton-${u}`), user_id: u, expires_at: later() })) }
  h.signIn.mockReset().mockImplementation(async ({ password }: { password: string }) => password === 'bon'
    ? { data: { user: { id: h.uid } }, error: null } : { data: { user: null }, error: { code: 'invalid_credentials' } })
})

describe('/api/vault', () => {
  it('refuse sans session valide', async () => { expect((await call({ action: 'list' }, 'faux')).status).toBe(401) })
  it('double authentification activée : refuse une session sans code', async () => {
    const jwt = (aal: string) => `x.${Buffer.from(JSON.stringify({ aal })).toString('base64url')}.y`
    expect((await call({ action: 'list' }, jwt('aal1'))).status).toBe(401)
    expect((await call({ action: 'list' }, jwt('aal2'))).status).toBe(200)
  })
  it('une personne non autorisée ne voit et ne fait rien', async () => {
    await add(); h.uid = 'u3'
    expect((await call({ action: 'list' })).body).toEqual({ access: false, is_manager: false, items: [], devices: [] })
    for (const action of ['reveal', 'save', 'delete', 'team', 'add_member', 'add_device', 'touch_challenge', 'touch_reveal'])
      expect((await call({ action, id: h.db.client_credentials[0].id, user_id: 'u3', account_password: 'bon' })).status).toBe(403)
  })
  it('rien en clair en base, et la liste ne contient jamais le mot de passe', async () => {
    await add()
    expect(JSON.stringify(h.db.client_credentials)).not.toMatch(/S3cret|admin/)
    const r = await call({ action: 'list' })
    expect(r.body.items[0]).toMatchObject({ client_name: 'Élan', username: 'admin', login_url: 'https://elan.fr/' })
    expect(JSON.stringify(r.body)).not.toMatch(/S3cret|password|_enc/)
    expect(r.cache).toBe('no-store')
  })
  it('montre le mot de passe seulement avec le bon mot de passe du compte, et le note dans l’historique', async () => {
    await add(); const id = h.db.client_credentials[0].id
    expect((await call({ action: 'reveal', id })).status).toBe(400)
    const bad = await call({ action: 'reveal', id, account_password: 'faux' })
    expect(bad.status).toBe(403); expect(JSON.stringify(bad.body)).not.toContain('S3cret')
    expect((await call({ action: 'reveal', id, account_password: 'bon' })).body).toEqual({ password: 'S3cret!' })
    expect(h.db.vault_attempts).toHaveLength(1) // seulement l'essai raté
    expect(Object.keys(h.db.vault_attempts[0]).sort()).toEqual(['created_at', 'id', 'user_id'])
    const hist = (await call({ action: 'history' })).body.history
    expect(hist.map((e: Row) => [e.user_name, e.action, e.target])).toEqual([['A', 'create', 'Élan (elan.fr)'], ['A', 'reveal', 'Élan (elan.fr), identifiant client']])
    expect(JSON.stringify(hist)).not.toContain('S3cret')
    h.uid = 'u2'; expect((await call({ action: 'history' })).status).toBe(200) // membre sans être responsable
    h.uid = 'u3'; expect((await call({ action: 'history' })).status).toBe(403)
  })
  it('bloque au 6e essai, même avec le bon mot de passe', async () => {
    await add(); const id = h.db.client_credentials[0].id
    for (let i = 0; i < 5; i++) await call({ action: 'reveal', id, account_password: 'faux' })
    expect((await call({ action: 'reveal', id, account_password: 'bon' })).status).toBe(429)
    expect(h.signIn).toHaveBeenCalledTimes(5)
  })
  it('modifier sans mot de passe garde l’ancien', async () => {
    await add(); const id = h.db.client_credentials[0].id
    await call({ action: 'save', id, client_name: 'Élan 2', login_url: '', username: 'x', password: '' })
    expect((await call({ action: 'reveal', id, account_password: 'bon' })).body.password).toBe('S3cret!')
  })
  it('identifiants client et admin : séparés, échangeables, et une ancienne app n’efface pas l’admin', async () => {
    const see = async (id: unknown, kind: string) => (await call({ action: 'reveal', id, kind, account_password: 'bon' })).body
    expect((await call({ action: 'save', client_name: 'X', username: '', password: '', admin_username: '', admin_password: '' })).status).toBe(400)
    expect((await call({ action: 'save', client_name: 'X', username: 'sans mdp', password: '', admin_username: 'root', admin_password: 'Adm1n!' })).status).toBe(400)
    await call({ action: 'save', client_name: 'X', username: '', password: '', admin_username: 'root', admin_password: 'Adm1n!' })
    const id = h.db.client_credentials[0].id
    expect((await call({ action: 'list' })).body.items[0]).toMatchObject({ has_client: false, has_admin: true, admin_username: 'root' })
    expect((await see(id, 'client')).error).toMatch(/Aucun/); expect((await see(id, 'admin')).password).toBe('Adm1n!')
    await call({ action: 'save', id, client_name: 'X', username: 'cli', password: 'Cli3nt!' }) // ancienne app
    expect((await see(id, 'admin')).password).toBe('Adm1n!'); expect((await see(id, 'client')).password).toBe('Cli3nt!')
    await call({ action: 'swap', id })
    expect((await see(id, 'admin')).password).toBe('Cli3nt!'); expect((await call({ action: 'list' })).body.items[0].username).toBe('root')
    expect(JSON.stringify(h.db.client_credentials)).not.toMatch(/Adm1n|Cli3nt/)
  })
  it('type de site : enregistré, contrôlé, et une ancienne app ne l’efface pas', async () => {
    const site = { action: 'save', client_name: 'X', login_url: 'x.fr', username: 'u', password: 'p' }
    expect((await call({ ...site, site_type: 'autre' })).status).toBe(400)
    await call({ ...site, site_type: 'vitrine' }); await call({ ...site, site_type: 'ecommerce' })
    expect((await call({ action: 'list' })).body.items.map((i: Row) => i.site_type)).toEqual(['vitrine', 'ecommerce'])
    await call({ ...site, id: h.db.client_credentials[1].id, password: '' })
    expect(h.db.client_credentials[1].site_type).toBe('ecommerce')
    expect((await call({ action: 'history' })).body.history[1].target).toBe('X (E-commerce, x.fr)')
  })
  it('e-mail : même mot de passe demandé, et noté à part dans l’historique', async () => {
    await add(); const id = h.db.client_credentials[0].id
    expect((await call({ action: 'reveal', id, mail: true, account_password: 'faux' })).status).toBe(403)
    expect((await call({ action: 'reveal', id, mail: true, account_password: 'bon' })).body.password).toBe('S3cret!')
    expect((await call({ action: 'history' })).body.history.map((e: Row) => e.action)).toEqual(['create', 'mail'])
  })
  it('seul le responsable donne l’accès, avec son mot de passe', async () => {
    expect((await call({ action: 'add_member', user_id: 'u3', account_password: 'faux' })).status).toBe(403)
    expect(h.db.vault_members).toHaveLength(2)
    expect((await call({ action: 'add_member', user_id: 'u3', account_password: 'bon' })).status).toBe(200)
    h.uid = 'u2'
    expect((await call({ action: 'remove_member', user_id: 'u3' })).status).toBe(403)
  })
  describe('verrou de la page', () => {
    const ALL = ['list', 'history', 'save', 'swap', 'delete', 'reveal', 'add_device', 'remove_devices', 'touch_challenge', 'touch_reveal', 'team', 'add_member', 'remove_member', 'inconnue']
    it('verrouillée : aucune action ne passe, même avec le mot de passe, et rien ne fuit', async () => {
      await add(); const id = h.db.client_credentials[0].id; const before = JSON.stringify(h.db)
      for (const unlock of ['', 'faux', 'jeton-u2', undefined, 12, sha256('jeton-u1')]) for (const action of ALL) {
        const r = await call({ action, id, unlock, account_password: 'bon', client_name: 'Pirate', password: 'x', user_id: 'u3' })
        expect(r.status).toBe(423); expect(r.body.locked).toBe(true); expect(JSON.stringify(r.body)).not.toMatch(/Élan|admin|S3cret/)
      }
      expect(JSON.stringify(h.db)).toBe(before)
      const st = await call({ action: 'status', unlock: '' })
      expect(st.body).toEqual({ access: true, is_manager: true, items: [], devices: [] })
    })
    it('mot de passe : ouvre pour 5 minutes, puis se referme', async () => {
      expect((await call({ action: 'unlock', account_password: 'faux' })).status).toBe(403)
      expect((await call({ action: 'unlock' })).status).toBe(400)
      const r = await call({ action: 'unlock', unlock: '', account_password: 'bon' })
      expect(r.body.seconds).toBe(300); expect(JSON.stringify(h.db.vault_unlocks)).not.toContain(r.body.unlock)
      expect((await call({ action: 'list', unlock: r.body.unlock })).status).toBe(200)
      vi.useFakeTimers({ now: Date.now() + 299_000, toFake: ['Date'] })
      try {
        expect((await call({ action: 'list', unlock: r.body.unlock })).status).toBe(200)
        vi.setSystemTime(Date.now() + 2_000)
        expect((await call({ action: 'list', unlock: r.body.unlock })).status).toBe(423)
      } finally { vi.useRealTimers() }
    })
    it('le bouton Verrouiller referme tout de suite, sans toucher aux autres', async () => {
      await call({ action: 'lock', unlock: 'jeton-u2' }); expect(h.db.vault_unlocks).toHaveLength(2)
      await call({ action: 'lock' }); expect((await call({ action: 'list' })).status).toBe(423)
      h.uid = 'u2'; expect((await call({ action: 'list' })).status).toBe(200)
    })
    it('les essais ratés sont bloqués comme pour les mots de passe', async () => {
      for (let i = 0; i < 5; i++) await call({ action: 'unlock', account_password: 'faux' })
      expect((await call({ action: 'unlock', account_password: 'bon' })).status).toBe(429)
    })
  })
  describe('Touch ID', () => {
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
    const jwk = publicKey.export({ format: 'jwk' })
    const x963 = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x!, 'base64url'), Buffer.from(jwk.y!, 'base64url')]).toString('base64')
    const sign = (t: string) => createSign('sha256').update(t).sign(privateKey, 'base64')
    const setup = async () => {
      await add(); await call({ action: 'save', client_name: 'Autre', username: '', password: 'Autre!' })
      const [a, b] = h.db.client_credentials.map((c) => c.id as string)
      const device_id = (await call({ action: 'add_device', public_key: x963, account_password: 'bon' })).body.id as string
      const challenge = async () => (await call({ action: 'touch_challenge', id: a, device_id })).body.challenge as string
      return { a, b, device_id, challenge }
    }
    it('activer Touch ID exige le mot de passe du compte', async () => {
      expect((await call({ action: 'add_device', public_key: x963, account_password: 'faux' })).status).toBe(403)
      expect(h.db.vault_devices ?? []).toHaveLength(0)
    })
    it('ouvre la page une seule fois par empreinte', async () => {
      const { device_id } = await setup()
      const ask = async () => (await call({ action: 'unlock_challenge', unlock: '', device_id })).body.challenge as string
      const go = (c: string, signature: string) => call({ action: 'unlock', unlock: '', device_id, challenge: c, signature })
      let c = await ask(); expect((await go(c, sign('autre'))).status).toBe(403)
      c = await ask(); const good = sign(unlockMessage(c)); const r = await go(c, good)
      expect((await call({ action: 'list', unlock: r.body.unlock })).status).toBe(200)
      expect((await go(c, good)).status).toBe(403)
      c = await ask(); h.db.vault_challenges[0].expires_at = '2020-01-01T00:00:00Z'; expect((await go(c, sign(unlockMessage(c)))).status).toBe(403)
      c = await ask(); h.uid = 'u2'; expect((await go(c, sign(unlockMessage(c)))).status).toBe(403)
    })
    it('une empreinte pour ouvrir la page ne montre pas un mot de passe, et inversement', async () => {
      const { a, device_id, challenge } = await setup()
      let c = (await call({ action: 'unlock_challenge', device_id })).body.challenge as string
      expect((await call({ action: 'touch_reveal', id: a, device_id, challenge: c, signature: sign(touchMessage(c, a)) })).status).toBe(403)
      c = await challenge()
      expect((await call({ action: 'unlock', device_id, challenge: c, signature: sign(unlockMessage(c)) })).status).toBe(403)
    })
    it('bonne signature acceptée une seule fois', async () => {
      const { a, device_id, challenge } = await setup(); const c = await challenge()
      const body = { action: 'touch_reveal', id: a, device_id, challenge: c, signature: sign(touchMessage(c, a)) }
      expect((await call(body)).body).toEqual({ password: 'S3cret!' })
      expect((await call(body)).status).toBe(403)
    })
    it('le type est fixé par le défi : une empreinte pour « client » ne montre jamais « admin »', async () => {
      const { a, device_id, challenge } = await setup()
      await call({ action: 'save', id: a, client_name: 'Élan', username: 'admin', password: '', admin_username: 'root', admin_password: 'Adm1n!' })
      let c = await challenge()
      expect((await call({ action: 'touch_reveal', id: a, kind: 'admin', device_id, challenge: c, signature: sign(touchMessage(c, a)) })).body.password).toBe('S3cret!')
      c = (await call({ action: 'touch_challenge', id: a, kind: 'admin', device_id })).body.challenge
      expect((await call({ action: 'touch_reveal', id: a, device_id, challenge: c, signature: sign(touchMessage(c, a)) })).body.password).toBe('Adm1n!')
    })
    it('refuse signature fausse, autre identifiant, défi expiré, autre personne', async () => {
      const { a, b, device_id, challenge } = await setup()
      let c = await challenge()
      expect((await call({ action: 'touch_reveal', id: a, device_id, challenge: c, signature: sign('autre') })).status).toBe(403)
      c = await challenge()
      expect((await call({ action: 'touch_reveal', id: b, device_id, challenge: c, signature: sign(touchMessage(c, b)) })).status).toBe(403)
      c = await challenge(); h.db.vault_challenges[0].expires_at = '2020-01-01T00:00:00Z'
      expect((await call({ action: 'touch_reveal', id: a, device_id, challenge: c, signature: sign(touchMessage(c, a)) })).status).toBe(403)
      c = await challenge(); h.uid = 'u2'
      expect((await call({ action: 'touch_reveal', id: a, device_id, challenge: c, signature: sign(touchMessage(c, a)) })).status).toBe(403)
    })
  })
  describe.each([['Touch ID', 'ec', 'https://bantime.vercel.app'], ['Windows Hello', 'rsa', 'http://tauri.localhost']] as const)('navigateur : %s', (_, type, site) => {
    const { privateKey, publicKey } = type === 'ec' ? generateKeyPairSync('ec', { namedCurve: 'P-256' }) : generateKeyPairSync('rsa', { modulusLength: 2048 })
    const passkey = publicKey.export({ format: 'der', type: 'spki' }).toString('base64url')
    const sha = (b: string | Buffer) => createHash('sha256').update(b).digest()
    /** Imite la réponse du navigateur. */
    const answer = (text: string, o: { origin?: string; rp?: string; flags?: number; type?: string; crossOrigin?: boolean } = {}) => {
      const client = Buffer.from(JSON.stringify({ type: o.type ?? 'webauthn.get', challenge: Buffer.from(text).toString('base64url'), origin: o.origin ?? site, crossOrigin: o.crossOrigin ?? false }))
      const auth = Buffer.concat([sha(o.rp ?? new URL(site).hostname), Buffer.from([o.flags ?? 5, 0, 0, 0, 0])])
      return { client_data: client.toString('base64url'), authenticator_data: auth.toString('base64url'), signature: createSign('sha256').update(Buffer.concat([auth, sha(client)])).sign(privateKey, 'base64url') }
    }
    const setup = async () => {
      await add(); const id = h.db.client_credentials[0].id as string
      const r = await call({ action: 'add_device', passkey, origin: site, account_password: 'bon' })
      const ref = { id, device_id: r.body.id }
      return { id, reveal: async (make: (text: string) => Row) => { const c = (await call({ action: 'touch_challenge', ...ref })).body.challenge; const body = { action: 'touch_reveal', ...ref, challenge: c, ...make(touchMessage(c, id)) }; return { body, res: await call(body) } } }
    }
    it('accepte une vraie réponse, une seule fois', async () => {
      const { reveal } = await setup(); const { body, res } = await reveal((t) => answer(t))
      expect(res.body).toEqual({ password: 'S3cret!' }); expect((await call(body)).status).toBe(403)
    })
    it('activation : exige le mot de passe, une adresse connue et une vraie clé', async () => {
      const on = (o: Row) => call({ action: 'add_device', passkey, origin: site, account_password: 'bon', ...o })
      expect((await on({ account_password: 'faux' })).status).toBe(403)
      expect((await on({ origin: 'https://pirate.fr' })).status).toBe(400)
      expect((await on({ passkey: 'abc' })).status).toBe(400)
      expect(h.db.vault_devices ?? []).toHaveLength(0)
    })
    it('refuse toute réponse trafiquée', async () => {
      const { reveal } = await setup(); const no = async (make: (t: string) => Row) => expect((await reveal(make)).res.status).toBe(403)
      await no(() => answer('autre défi'))
      await no((t) => answer(t, { origin: 'https://pirate.fr' }))
      await no((t) => answer(t, { rp: 'pirate.fr' }))
      await no((t) => answer(t, { flags: 1 })) // présence sans empreinte ni code
      await no((t) => answer(t, { type: 'webauthn.create' }))
      await no((t) => answer(t, { crossOrigin: true }))
      await no((t) => ({ ...answer(t), signature: answer('autre').signature }))
      await no((t) => ({ signature: answer(t).signature }))
      expect((await reveal((t) => answer(t))).res.status).toBe(200)
    })
  })
  it('sans VAULT_KEY, rien n’est enregistré', async () => {
    delete process.env.VAULT_KEY
    expect((await add()).status).toBe(500); expect(h.db.client_credentials ?? []).toHaveLength(0)
  })
})
