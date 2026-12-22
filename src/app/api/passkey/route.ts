import { cookies } from 'next/headers'
import { NextRequest, NextResponse } from 'next/server'
import { getCaller, getUserOnly, tokenSession } from '@/lib/api-user'
import { confirmPassword, ok, Refused } from '@/lib/confirm-password'
import { loginMessage, PASSKEY_COOKIE } from '@/lib/passkey-login'
import { createAdminClient } from '@/lib/supabase/admin'
import { createServerClient } from '@/lib/supabase/server'
import { packPasskey, verifyPasskey } from '@/lib/vault-crypto'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const text = (v: unknown, max: number) => (typeof v === 'string' ? v : '').slice(0, max)
const COOKIE = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 400 * 86_400 } as const

export async function POST(req: NextRequest) {
  try {
    // Seulement depuis le site lui-même : un autre site ne peut pas déclencher une connexion
    const origin = req.headers.get('origin') ?? ''
    let host = ''
    try { host = new URL(origin).host } catch { /* refusé juste après */ }
    if (!host || host !== req.headers.get('host')) throw new Refused('Requête refusée.', 403)

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
    const admin = createAdminClient()
    const jar = await cookies()

    // ── Sans être connecté ──
    if (body.action === 'challenge' || body.action === 'login' || body.action === 'verify') {
      const credential = jar.get(PASSKEY_COOKIE)?.value ?? ''
      const key = credential ? ok(await admin.from('login_passkeys').select('id, user_id, credential_id, public_key').eq('credential_id', credential).maybeSingle()) : null
      if (!key) {
        jar.delete(PASSKEY_COOKIE)
        throw new Refused('Cet appareil n’est plus activé. Connecte-toi avec ton mot de passe, puis réactive-le dans Mon profil.', 403)
      }
      if (body.action === 'challenge') {
        ok(await admin.from('login_challenges').delete().eq('passkey_id', key.id)) // un seul défi en attente par appareil
        const c = ok(await admin.from('login_challenges').insert({ passkey_id: key.id, expires_at: new Date(Date.now() + 120_000).toISOString() }).select('id').single()) as { id: string }
        return json({ challenge: c.id, credential: key.credential_id })
      }
      const refused = () => new Refused('Connexion refusée, utilise ton mot de passe.', 403)
      const challenge = text(body.challenge, 50)
      // Supprimé en le lisant : un défi ne sert qu'une fois, même en cas d'échec
      const used = ok(await admin.from('login_challenges').delete().eq('id', challenge).eq('passkey_id', key.id).gt('expires_at', new Date().toISOString()).select('id').maybeSingle())
      const valid = verifyPasskey(key.public_key, loginMessage(challenge), { signature: text(body.signature, 2000), authenticatorData: text(body.authenticator_data, 4000), clientData: text(body.client_data, 4000) })
      if (!used || !valid) throw refused()

      // Déjà connecté avec le mot de passe : Face ID remplace le code à 6 chiffres pour cette session
      if (body.action === 'verify') {
        const me = await getUserOnly(admin, req.headers.get('Authorization'))
        if ('error' in me || me.user.id !== key.user_id) throw refused()
        const sid = tokenSession(me.token)
        if (!/^[0-9a-f-]{36}$/i.test(sid)) throw refused()
        ok(await admin.from('device_verified_sessions').upsert({ session_id: sid, user_id: key.user_id }))
        ok(await admin.from('login_passkeys').update({ last_used_at: new Date().toISOString() }).eq('id', key.id))
        return json({ success: true })
      }

      // Ouvre la session : lien à usage unique créé et consommé ici, jamais envoyé au navigateur ni par e-mail
      const { data: owner, error: e1 } = await admin.auth.admin.getUserById(key.user_id)
      if (e1 || !owner.user?.email) throw refused()
      const { data: link, error: e2 } = await admin.auth.admin.generateLink({ type: 'magiclink', email: owner.user.email })
      if (e2 || link.user?.id !== key.user_id) throw refused()
      const supabase = await createServerClient()
      const { data: session, error: e3 } = await supabase.auth.verifyOtp({ type: 'magiclink', token_hash: link.properties.hashed_token })
      if (e3 || session.user?.id !== key.user_id) {
        if (session?.session) await supabase.auth.signOut({ scope: 'local' })
        throw refused()
      }
      ok(await admin.from('login_passkeys').update({ last_used_at: new Date().toISOString() }).eq('id', key.id))
      // Mot de passe remplacé par l'appareil + Face ID / Touch ID / Windows Hello : vaut la double authentification
      const sid = session.session ? tokenSession(session.session.access_token) : ''
      if (/^[0-9a-f-]{36}$/i.test(sid)) ok(await admin.from('device_verified_sessions').upsert({ session_id: sid, user_id: key.user_id }))
      jar.set(PASSKEY_COOKIE, key.credential_id, COOKIE)
      return json({ success: true })
    }

    // ── Connecté : gérer ses appareils ──
    const caller = await getCaller(admin, req.headers.get('Authorization'))
    if ('error' in caller) throw new Refused(caller.error, caller.status)
    const { user } = caller
    switch (body.action) {
      case 'list': {
        const mine = jar.get(PASSKEY_COOKIE)?.value
        const rows = ok(await admin.from('login_passkeys').select('id, label, created_at, last_used_at, credential_id').eq('user_id', user.id).order('created_at')) ?? []
        return json({ devices: rows.map(({ credential_id, ...d }) => ({ ...d, current: credential_id === mine })) })
      }
      case 'add': {
        const credential = text(body.credential, 1500)
        const key = packPasskey(origin, text(body.public_key, 2000))
        if (!key || !/^[A-Za-z0-9_-]{16,1400}$/.test(credential)) throw new Refused('Clé de l’appareil invalide.')
        await confirmPassword(admin, user, body.account_password)
        // Réactivation sur le même appareil : remplace l'ancienne clé de ce navigateur
        const old = jar.get(PASSKEY_COOKIE)?.value
        if (old) ok(await admin.from('login_passkeys').delete().eq('credential_id', old).eq('user_id', user.id))
        ok(await admin.from('login_passkeys').insert({ user_id: user.id, credential_id: credential, public_key: key, label: text(body.label, 60) }))
        jar.set(PASSKEY_COOKIE, credential, COOKIE)
        return json({ success: true })
      }
      case 'remove': {
        const id = text(body.id, 50)
        const gone = ok(await admin.from('login_passkeys').delete().eq('id', id).eq('user_id', user.id).select('credential_id').maybeSingle())
        if (gone && gone.credential_id === jar.get(PASSKEY_COOKIE)?.value) jar.delete(PASSKEY_COOKIE)
        return json({ success: true })
      }
      default: throw new Refused('Action inconnue.')
    }
  } catch (e) {
    if (e instanceof Refused) return json({ error: e.message }, e.status)
    console.error('[passkey]', e instanceof Error ? e.message : 'erreur') // jamais le contenu de la requête
    return json({ error: 'Erreur du serveur, réessaie.' }, 500)
  }
}
