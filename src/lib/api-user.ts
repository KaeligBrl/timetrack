import type { SupabaseClient, User } from '@supabase/supabase-js'

export type Caller = { user: User } | { error: string; status: number }

/** Niveau d'assurance inscrit dans le jeton (déjà vérifié par getUser). */
function tokenLevel(token: string): string {
  try { return (JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()) as { aal?: string }).aal ?? '' } catch { return '' }
}

/** Utilisateur d'une requête à une route /api ; refuse une session sans code si la double authentification est activée. */
export async function getCaller(admin: SupabaseClient, header: string | null): Promise<Caller> {
  if (!header?.startsWith('Bearer ')) return { error: 'Non connecté', status: 401 }
  const token = header.slice(7)
  const { data: { user }, error } = await admin.auth.getUser(token)
  if (error || !user) return { error: 'Session invalide, reconnecte-toi.', status: 401 }
  if (user.factors?.some((f) => f.status === 'verified') && tokenLevel(token) !== 'aal2') return { error: 'Code de double authentification requis : reconnecte-toi.', status: 401 }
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
