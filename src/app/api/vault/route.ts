import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { decrypt, encrypt, isPasskey, isTouchKey, packPasskey, vaultKey, verifyPasskey, verifyTouch } from '@/lib/vault-crypto'
import { getCaller } from '@/lib/api-user'
import { confirmPassword, ok, Refused } from '@/lib/confirm-password'
import { accessLabel, cleanUrl, KINDS, SITE_TYPES, touchMessage, unlockMessage, type Kind } from '@/lib/vault'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const UNLOCK_SECONDS = 5 * 60 // sans rien faire sur la page
const UNLOCK_MAX_SECONDS = 30 * 60 // au total, même en restant actif : ensuite, nouvelle vérification
const tokenHash = (t: string) => createHash('sha256').update(t).digest('hex')

const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const text = (v: unknown, max: number) => (typeof v === 'string' ? v : '').slice(0, max)

const siteName = (r: { client_name: string; login_url: string; site_type?: string; platform?: string }) => {
  let host = ''
  try { host = new URL(r.login_url).host } catch { /* pas d'adresse */ }
  const details = [accessLabel(r), host].filter(Boolean).join(', ')
  return details ? `${r.client_name} (${details})` : r.client_name
}

export async function POST(req: NextRequest) {
  try {
    const admin = createAdminClient()
    const caller = await getCaller(admin, req.headers.get('Authorization'))
    if ('error' in caller) throw new Refused(caller.error, caller.status)
    const { user } = caller

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
    const me = ok(await admin.from('vault_members').select('is_manager').eq('user_id', user.id).maybeSingle()) as { is_manager: boolean } | null
    if (!me) {
      if (body.action === 'list' || body.action === 'status') return json({ access: false, is_manager: false, items: [], devices: [] })
      throw new Refused('Tu n’as pas accès au coffre.', 403)
    }
    try { vaultKey() } catch { throw new Refused('Coffre non configuré : la clé VAULT_KEY manque dans Vercel.', 500) }

    const history = async (action: string, target = '') => {
      const p = ok(await admin.from('profiles').select('first_name, full_name, email').eq('id', user.id).maybeSingle()) as { first_name: string | null; full_name: string | null; email: string | null } | null
      ok(await admin.from('vault_history').insert({ user_id: user.id, user_name: p?.first_name || p?.full_name || user.email || 'Membre', action, target }))
    }

    const id = text(body.id, 50)
    const find = async () => {
      const row = ok(await admin.from('client_credentials').select('id, client_name, site_type, platform, login_url, username_enc, password_enc, admin_username_enc, admin_password_enc').eq('id', id).maybeSingle())
      if (!row) throw new Refused('Identifiant introuvable.', 404)
      return row
    }

    // Absent dans les apps pas encore à jour : identifiant client
    const asked: Kind = body.kind === 'admin' ? 'admin' : 'client'
    type Secrets = { id: string; password_enc: string | null; admin_password_enc: string | null }
    const sealed = (row: Secrets, kind: Kind) => {
      const v = kind === 'admin' ? row.admin_password_enc : row.password_enc
      if (!v) throw new Refused(`Aucun mot de passe ${kind} pour ce site.`, 404)
      return v
    }
    const openPassword = (row: Secrets, kind: Kind) => decrypt(sealed(row, kind), `${row.id}:${kind === 'admin' ? 'admin_password' : 'password'}`)

    const deviceIds = async () => (ok(await admin.from('vault_devices').select('id').eq('user_id', user.id)) ?? []).map((d) => d.id)
    const findDevice = async () => {
      const device = ok(await admin.from('vault_devices').select('id, public_key').eq('id', text(body.device_id, 50)).eq('user_id', user.id).maybeSingle())
      if (!device) throw new Refused('Cet appareil n’est plus activé, utilise ton mot de passe.', 403)
      return device
    }
    const newChallenge = async (kind: Kind | 'unlock', credential_id: string | null) => {
      const device = await findDevice()
      ok(await admin.from('vault_challenges').delete().eq('device_id', device.id)) // un seul défi en attente par appareil
      const c = ok(await admin.from('vault_challenges').insert({ device_id: device.id, credential_id, kind, expires_at: new Date(Date.now() + 120_000).toISOString() }).select('id').single()) as { id: string }
      return json({ challenge: c.id })
    }
    const signedBy = (publicKey: string, signed: string) => isPasskey(publicKey)
      ? verifyPasskey(publicKey, signed, { signature: text(body.signature, 2000), authenticatorData: text(body.authenticator_data, 4000), clientData: text(body.client_data, 4000) })
      : verifyTouch(publicKey, signed, text(body.signature, 300))

    // Verrou de la page : seules ces actions passent sans déverrouillage, et aucune ne renvoie d'identifiant
    switch (body.action) {
      case 'status': return json({ access: true, is_manager: me.is_manager, items: [], devices: await deviceIds() })
      case 'unlock_challenge': return await newChallenge('unlock', null)
      case 'unlock': {
        if (body.challenge) {
          const device = await findDevice()
          const challenge = text(body.challenge, 50)
          const used = ok(await admin.from('vault_challenges').delete().eq('id', challenge).eq('device_id', device.id).eq('kind', 'unlock')
            .gt('expires_at', new Date().toISOString()).select('id').maybeSingle())
          if (!used || !signedBy(device.public_key, unlockMessage(challenge))) throw new Refused('Vérification refusée, utilise ton mot de passe.', 403)
        } else await confirmPassword(admin, user, body.account_password)
        ok(await admin.from('vault_unlocks').delete().lt('expires_at', new Date().toISOString()))
        // Heure d'ouverture jointe au jeton : modifiée, l'empreinte ne correspond plus. Sert au plafond de 30 minutes.
        const unlock = `${randomBytes(32).toString('base64url')}.${Date.now()}`
        ok(await admin.from('vault_unlocks').insert({ token_hash: tokenHash(unlock), user_id: user.id, expires_at: new Date(Date.now() + UNLOCK_SECONDS * 1000).toISOString() }))
        return json({ unlock, seconds: UNLOCK_SECONDS })
      }
      case 'lock':
        ok(await admin.from('vault_unlocks').delete().eq('token_hash', tokenHash(text(body.unlock, 120))).eq('user_id', user.id))
        return json({ success: true })
    }
    const open = ok(await admin.from('vault_unlocks').select('user_id').eq('token_hash', tokenHash(text(body.unlock, 120))).eq('user_id', user.id).gt('expires_at', new Date().toISOString()).maybeSingle())
    // Sans le champ « unlock » : app pas encore à jour, qui n'a pas d'écran de déverrouillage
    if (!open) return json({ locked: true, error: typeof body.unlock === 'string' ? 'Identifiants verrouillés : déverrouille la page.' : 'Identifiants verrouillés : mets Sheb’app à jour pour les ouvrir.' }, 423)

    switch (body.action) {
      // Activité sur la page : 5 minutes de plus, sans dépasser 30 minutes depuis l'ouverture
      case 'extend': {
        const started = Number(text(body.unlock, 120).split('.')[1])
        const until = Math.min(Date.now() + UNLOCK_SECONDS * 1000, (started || Date.now()) + UNLOCK_MAX_SECONDS * 1000)
        if (!started || until <= Date.now()) return json({ seconds: 0 })
        ok(await admin.from('vault_unlocks').update({ expires_at: new Date(until).toISOString() }).eq('token_hash', tokenHash(text(body.unlock, 120))).eq('user_id', user.id))
        return json({ seconds: Math.floor((until - Date.now()) / 1000) })
      }
      case 'list': {
        const rows = ok(await admin.from('client_credentials').select('id, client_name, site_type, platform, login_url, username_enc, password_enc, admin_username_enc, admin_password_enc, updated_at').order('client_name')) ?? []
        const items = rows.map((r) => {
          const name = (enc: string | null, field: string) => {
            if (!enc) return ''
            try { return decrypt(enc, `${r.id}:${field}`) } catch { return '⚠ illisible' } // clé changée
          }
          return { id: r.id, client_name: r.client_name, site_type: r.site_type ?? '', platform: r.platform ?? '', label: '' /* attendu par les apps pas encore à jour */, login_url: r.login_url,
            username: name(r.username_enc, 'username'), admin_username: name(r.admin_username_enc, 'admin_username'), has_client: !!r.password_enc, has_admin: !!r.admin_password_enc, updated_at: r.updated_at }
        })
        return json({ access: true, is_manager: me.is_manager, items, devices: await deviceIds() })
      }
      case 'history':
        return json({ history: ok(await admin.from('vault_history').select('id, user_name, action, target, created_at').order('id', { ascending: false }).limit(100)) ?? [] })
      case 'save': {
        const client_name = text(body.client_name, 200).trim()
        const login_url = cleanUrl(text(body.login_url, 2000))
        if (!client_name) throw new Refused('Indique le client.')
        if (login_url === null) throw new Refused('Adresse de connexion invalide.')
        const old = id ? await find() : null
        // Absent dans les apps pas encore à jour : type inchangé
        const site_type = typeof body.site_type === 'string' ? body.site_type : (old?.site_type ?? '') as string
        if (site_type && !SITE_TYPES.some((t) => t.key === site_type)) throw new Refused('Type de site inconnu.')
        // Absent dans les apps pas encore à jour : nom inchangé
        const platform = site_type !== 'plateforme' ? '' : (typeof body.platform === 'string' ? text(body.platform, 80) : (old?.platform ?? '') as string).trim()
        if (site_type === 'plateforme' && !platform) throw new Refused('Indique le nom de la plateforme (Instagram, Facebook…).')
        const rowId = old?.id ?? randomUUID()
        const secret: Record<string, string> = {}
        let filled = false
        for (const k of KINDS) {
          const had = !!(k.key === 'admin' ? old?.admin_password_enc : old?.password_enc)
          if (had) filled = true
          if (typeof body[k.user] !== 'string' && typeof body[k.pass] !== 'string') continue // champ inconnu d'une ancienne app : inchangé
          const username = text(body[k.user], 500).trim()
          const password = typeof body[k.pass] === 'string' ? (body[k.pass] as string) : ''
          if (password.length > 2000) throw new Refused('Mot de passe trop long.')
          if (!username && !password && !had) continue
          if (!password && !had) throw new Refused(`Indique le mot de passe de l’${k.label.toLowerCase()}.`)
          filled = true
          secret[`${k.user}_enc`] = encrypt(username, `${rowId}:${k.user}`)
          if (password) secret[`${k.pass}_enc`] = encrypt(password, `${rowId}:${k.pass}`)
        }
        if (!filled) throw new Refused('Remplis au moins un des deux identifiants, client ou admin.')
        const row = { client_name, site_type, platform, login_url, updated_at: new Date().toISOString() }
        if (id) ok(await admin.from('client_credentials').update({ ...row, ...secret }).eq('id', rowId))
        else ok(await admin.from('client_credentials').insert({ id: rowId, ...row, ...secret }))
        await history(id ? 'update' : 'create', siteName(row))
        return json({ success: true })
      }
      // Échange client et admin : rechiffré, car chaque texte est lié à son champ
      case 'swap': {
        const row = await find()
        const move = (enc: string | null, from: string, to: string) => (enc ? encrypt(decrypt(enc, `${row.id}:${from}`), `${row.id}:${to}`) : null)
        const swapped = {
          username_enc: move(row.admin_username_enc, 'admin_username', 'username'), password_enc: move(row.admin_password_enc, 'admin_password', 'password'),
          admin_username_enc: move(row.username_enc, 'username', 'admin_username'), admin_password_enc: move(row.password_enc, 'password', 'admin_password'),
        }
        ok(await admin.from('client_credentials').update({ ...swapped, updated_at: new Date().toISOString() }).eq('id', row.id))
        await history('update', siteName(row))
        return json({ success: true })
      }
      case 'delete': {
        const row = await find()
        ok(await admin.from('client_credentials').delete().eq('id', row.id))
        await history('delete', siteName(row))
        return json({ success: true })
      }
      case 'reveal': {
        const row = await find()
        sealed(row, asked)
        await confirmPassword(admin, user, body.account_password)
        await history(body.mail === true ? 'mail' : 'reveal', `${siteName(row)}, identifiant ${asked}`) // avant l'envoi : pas de consultation sans trace
        return json({ password: openPassword(row, asked) })
      }
      // Touch ID et Windows Hello : 1) enregistrement de l'appareil avec le mot de passe, 2) défi, 3) signature débloquée par l'empreinte
      case 'add_device': {
        const native = text(body.public_key, 200)
        const key = body.passkey ? packPasskey(text(body.origin, 200), text(body.passkey, 2000)) : isTouchKey(native) ? native : null
        if (!key) throw new Refused('Clé de l’appareil invalide.')
        await confirmPassword(admin, user, body.account_password)
        const device = ok(await admin.from('vault_devices').insert({ user_id: user.id, public_key: key }).select('id').single()) as { id: string }
        return json({ id: device.id })
      }
      case 'remove_devices': {
        ok(await admin.from('vault_devices').delete().eq('user_id', user.id))
        return json({ success: true })
      }
      case 'touch_challenge': {
        return await newChallenge(asked, (await find()).id)
      }
      case 'touch_reveal': {
        const row = await find()
        const device = await findDevice()
        const challenge = text(body.challenge, 50)
        // Supprimé en le lisant : un défi ne sert qu'une fois, même en cas d'échec
        const used = ok(await admin.from('vault_challenges').delete().eq('id', challenge).eq('device_id', device.id).eq('credential_id', row.id)
          .gt('expires_at', new Date().toISOString()).select('id, kind').maybeSingle())
        if (!used || !signedBy(device.public_key, touchMessage(challenge, row.id))) throw new Refused('Vérification refusée, utilise ton mot de passe.', 403)
        const kind: Kind = used.kind === 'admin' ? 'admin' : 'client' // fixé au moment du défi
        sealed(row, kind)
        await history(body.mail === true ? 'mail' : 'reveal_touch', `${siteName(row)}, identifiant ${kind}`)
        return json({ password: openPassword(row, kind) })
      }
      case 'team': case 'add_member': case 'remove_member': {
        if (!me.is_manager) throw new Refused('Réservé au responsable du coffre.', 403)
        const profiles = (ok(await admin.from('profiles').select('id, first_name, full_name, email')) ?? []) as { id: string; first_name: string | null; full_name: string | null; email: string | null }[]
        const nameOf = (uid: string | null) => { const p = profiles.find((x) => x.id === uid); return p?.first_name || p?.full_name || p?.email || 'Compte supprimé' }
        if (body.action === 'team') {
          const members = ok(await admin.from('vault_members').select('user_id, is_manager')) ?? []
          return json({
            // L'e-mail distingue deux personnes au même prénom : on donne accès à des mots de passe
            people: profiles.map((p) => { const m = members.find((x) => x.user_id === p.id); return { id: p.id, name: `${nameOf(p.id)}${p.email ? ` (${p.email})` : ''}`, member: !!m, is_manager: !!m?.is_manager } })
              .sort((a, b) => Number(b.member) - Number(a.member) || a.name.localeCompare(b.name, 'fr')),
            log: [], // attendu par les apps pas encore à jour
          })
        }
        const target = text(body.user_id, 50)
        if (!profiles.some((p) => p.id === target)) throw new Refused('Personne introuvable.', 404)
        if (body.action === 'add_member') {
          await confirmPassword(admin, user, body.account_password)
          ok(await admin.from('vault_members').upsert({ user_id: target }, { onConflict: 'user_id', ignoreDuplicates: true }))
          await history('add_member', nameOf(target))
        } else {
          if (target === user.id) throw new Refused('Tu ne peux pas retirer ton propre accès.')
          ok(await admin.from('vault_members').delete().eq('user_id', target))
          await history('remove_member', nameOf(target))
        }
        return json({ success: true })
      }
      default: throw new Refused('Action inconnue.')
    }
  } catch (e) {
    if (e instanceof Refused) return json({ error: e.message }, e.status)
    console.error('[vault]', e instanceof Error ? e.message : 'erreur') // jamais le contenu de la requête
    return json({ error: 'Erreur du serveur, réessaie.' }, 500)
  }
}
