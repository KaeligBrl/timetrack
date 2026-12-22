import type { SupabaseClient, User } from '@supabase/supabase-js'

export type Caller = { user: User } | { error: string; status: number }

/** Niveau d'assurance inscrit dans le jeton (déjà vérifié par getUser). */
function claims(token: string): { aal?: string; session_id?: string } {
  try { return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) } catch { return {} }
}
const tokenLevel = (token: string) => claims(token).aal ?? ''
/** Identifiant de la session du jeton (déjà vérifié par getUser). */
export const tokenSession = (token: string) => claims(token).session_id ?? ''

/** Session validée par Face ID / Touch ID / Windows Hello (vaut le code à 6 chiffres). */
export async function deviceVerified(admin: SupabaseClient, userId: string, token: string): Promise<boolean> {
  const sid = tokenSession(token)
  if (!/^[0-9a-f-]{36}$/i.test(sid)) return false
  const { data } = await admin.from('device_verified_sessions').select('session_id').eq('session_id', sid).eq('user_id', userId).maybeSingle()
  return !!data
}

/** Utilisateur du jeton, sans exiger la double authentification (pour la valider). */
export async function getUserOnly(admin: SupabaseClient, header: string | null): Promise<{ user: User; token: string } | { error: string; status: number }> {
  if (!header?.startsWith('Bearer ')) return { error: 'Non connecté', status: 401 }
  const token = header.slice(7)
  const { data: { user }, error } = await admin.auth.getUser(token)
  return error || !user ? { error: 'Session invalide, reconnecte-toi.', status: 401 } : { user, token }
}

/** Utilisateur d'une requête à une route /api ; refuse une session sans code si la double authentification est activée. */
export async function getCaller(admin: SupabaseClient, header: string | null): Promise<Caller> {
  if (!header?.startsWith('Bearer ')) return { error: 'Non connecté', status: 401 }
  const token = header.slice(7)
  const { data: { user }, error } = await admin.auth.getUser(token)
  if (error || !user) return { error: 'Session invalide, reconnecte-toi.', status: 401 }
  if (user.factors?.some((f) => f.status === 'verified') && tokenLevel(token) !== 'aal2' && !(await deviceVerified(admin, user.id, token))) return { error: 'Code de double authentification requis : reconnecte-toi.', status: 401 }
  return { user }
}

/** Comme getCaller, mais réservé aux admins de l'équipe. */
export async function getAdminCaller(admin: SupabaseClient, header: string | null): Promise<Caller> {
  const c = await getCaller(admin, header)
  if ('error' in c) return c
  const { data, error } = await admin.from('team_admins').select('user_id').eq('user_id', c.user.id).maybeSingle()
  if (error || !data) return { error: 'Réservé aux admins.', status: 403 }
  return c
}
