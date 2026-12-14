import { useSyncExternalStore } from 'react'
import { supabase } from './supabase'

// Photos de profil de toute l'équipe, chargées une fois et partagées par tous les <Avatar>.
let byId: Record<string, string> = {}
let byName: Record<string, string> = {}
const listeners = new Set<() => void>()
const norm = (s: string) => s.trim().toLowerCase()

export async function loadAvatars() {
  const { data } = await supabase.from('profiles').select('id, first_name, last_name, full_name, email, avatar_url').not('avatar_url', 'is', null)
  const ids: Record<string, string> = {}, names: Record<string, string> = {}
  for (const p of (data ?? []) as Record<string, string | null>[]) {
    const url = p.avatar_url!
    ids[p.id!] = url
    for (const n of [p.first_name, [p.first_name, p.last_name].filter(Boolean).join(' '), p.full_name, p.email]) if (n) names[norm(n)] = url
  }
  byId = ids; byName = names
  listeners.forEach(l => l())
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

/** URL de la photo : par id si connu, sinon par nom affiché. */
export function useAvatarSrc(id?: string | null, name?: string): string | null {
  return useSyncExternalStore(subscribe, () => (id && byId[id]) || (name && byName[norm(name)]) || null)
}
