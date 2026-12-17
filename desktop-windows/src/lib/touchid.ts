import { invoke } from '@tauri-apps/api/core'
import { supabase } from './supabase'
import { vaultCall } from './api'
import { enablePasskey, passkeyAvailable, passkeyName, revealWithPasskey, savedPasskey, unlockWithPasskey } from './passkey'
import { touchMessage, unlockMessage, type Credential, type Kind } from './vault'
import type { Unlocked } from './vault-lock'

// La « clé » gardée ici est illisible hors de la puce de ce Mac et inutilisable sans l'empreinte.
type Saved = { device_id: string; blob: string }
type AnySaved = Saved | NonNullable<ReturnType<typeof savedPasskey>>
// App Windows : pas de puce Apple, on passe par Windows Hello
const isWindows = location.hostname === 'tauri.localhost'
export const touchName = isWindows ? passkeyName() : 'Touch ID'
const storageKey = async () => `shebapp_touchid_${(await supabase.auth.getSession()).data.session?.user.id ?? ''}`

export const touchIdAvailable = () => isWindows ? passkeyAvailable() : invoke<boolean>('touch_id_available').catch(() => false)

export async function savedTouchId(devices: string[] | null): Promise<AnySaved | null> {
  if (isWindows) return savedPasskey((await supabase.auth.getSession()).data.session?.user.id ?? '', devices)
  try {
    const s = JSON.parse(localStorage.getItem(await storageKey()) ?? 'null') as Saved | null
    return s && (!devices || devices.includes(s.device_id)) ? s : null
  } catch { return null }
}

export async function enableTouchId(accountPassword: string) {
  if (isWindows) {
    const user = (await supabase.auth.getSession()).data.session?.user
    if (!user) throw new Error('Non connecté')
    return enablePasskey(vaultCall, { id: user.id, email: user.email ?? 'Sheb’app' }, accountPassword)
  }
  const [blob, public_key] = (await invoke<string>('touch_id_create')).split(':')
  const { id } = await vaultCall<{ id: string }>({ action: 'add_device', public_key, account_password: accountPassword })
  localStorage.setItem(await storageKey(), JSON.stringify({ device_id: id, blob }))
}

export async function revealWithTouchId(saved: AnySaved, item: Credential, kind: Kind, mail = false): Promise<string> {
  if ('credential' in saved) return revealWithPasskey(vaultCall, saved, item.id, kind, mail)
  const ref = { id: item.id, device_id: saved.device_id }
  const { challenge } = await vaultCall<{ challenge: string }>({ action: 'touch_challenge', kind, ...ref })
  const signature = await invoke<string>('touch_id_sign', { blob: saved.blob, message: touchMessage(challenge, item.id), reason: `${mail ? 'envoyer' : 'voir'} le mot de passe ${kind} de ${item.client_name}` })
  return (await vaultCall<{ password: string }>({ action: 'touch_reveal', ...ref, challenge, signature, mail })).password
}

export async function unlockWithTouchId(saved: AnySaved): Promise<Unlocked> {
  if ('credential' in saved) return unlockWithPasskey(vaultCall, saved)
  const { challenge } = await vaultCall<{ challenge: string }>({ action: 'unlock_challenge', device_id: saved.device_id })
  const signature = await invoke<string>('touch_id_sign', { blob: saved.blob, message: unlockMessage(challenge), reason: 'déverrouiller les identifiants' })
  return vaultCall<Unlocked>({ action: 'unlock', device_id: saved.device_id, challenge, signature })
}
