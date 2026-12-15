import { invoke } from '@tauri-apps/api/core'
import { supabase } from './supabase'
import { vaultCall } from './api'
import { touchMessage, type Credential, type Kind } from './vault'

// La « clé » gardée ici est illisible hors de la puce de ce Mac et inutilisable sans l'empreinte.
type Saved = { device_id: string; blob: string }
const storageKey = async () => `shebapp_touchid_${(await supabase.auth.getSession()).data.session?.user.id ?? ''}`

export const touchIdAvailable = () => invoke<boolean>('touch_id_available').catch(() => false)

export async function savedTouchId(devices: string[]): Promise<Saved | null> {
  try {
    const s = JSON.parse(localStorage.getItem(await storageKey()) ?? 'null') as Saved | null
    return s && devices.includes(s.device_id) ? s : null
  } catch { return null }
}

export async function enableTouchId(accountPassword: string) {
  const [blob, public_key] = (await invoke<string>('touch_id_create')).split(':')
  const { id } = await vaultCall<{ id: string }>({ action: 'add_device', public_key, account_password: accountPassword })
  localStorage.setItem(await storageKey(), JSON.stringify({ device_id: id, blob }))
}

export async function revealWithTouchId(saved: Saved, item: Credential, kind: Kind): Promise<string> {
  const ref = { id: item.id, device_id: saved.device_id }
  const { challenge } = await vaultCall<{ challenge: string }>({ action: 'touch_challenge', kind, ...ref })
  const signature = await invoke<string>('touch_id_sign', { blob: saved.blob, message: touchMessage(challenge, item.id), reason: `voir le mot de passe ${kind} de ${item.client_name}` })
  return (await vaultCall<{ password: string }>({ action: 'touch_reveal', ...ref, challenge, signature })).password
}
