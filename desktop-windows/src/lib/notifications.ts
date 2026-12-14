// Centre de notifications : commentaires sur mes projets assignés + mentions.
// Copie identique dans desktop-windows (le client Supabase est passé en paramètre).

export type NotifItem = {
  id: string; created_at: string; body: string
  branch_id: string; branch_name: string; project_id: string | null; project_slug: string | null; project_name: string | null
  author_id: string; author: string; mentioned: boolean
}

type Row = Record<string, unknown>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = { from: (t: string) => any }

const nameOf = (p: Row | undefined) =>
  [p?.first_name, p?.last_name].filter(Boolean).join(' ') || (p?.full_name as string) || (p?.email as string) || 'Quelqu’un'

/** Derniers commentaires des autres sur mes projets assignés ou qui me mentionnent (les plus récents d'abord). */
export async function loadNotifications(db: Client, uid: string, opts: { since?: string; limit?: number } = {}): Promise<NotifItem[]> {
  const { data: assigned } = await db.from('branch_assignments').select('branch_id').eq('user_id', uid)
  const ids = ((assigned ?? []) as Row[]).map((a) => a.branch_id as string)
  const filter = ids.length ? `branch_id.in.(${ids.join(',')}),mentions.cs.{${uid}}` : `mentions.cs.{${uid}}`
  let q = db.from('branch_comments')
    .select('id, branch_id, user_id, body, created_at, mentions, branches(name, project_id, projects(name, slug))')
    .or(filter).neq('user_id', uid)
  if (opts.since) q = q.gt('created_at', opts.since)
  const { data } = await q.order('created_at', { ascending: false }).limit(opts.limit ?? 40)
  const rows = (data ?? []) as Row[]
  if (!rows.length) return []
  const uids = [...new Set(rows.map((r) => r.user_id as string))]
  const { data: profs } = await db.from('profiles').select('id, first_name, last_name, full_name, email').in('id', uids)
  const byId = new Map(((profs ?? []) as Row[]).map((p) => [p.id as string, p]))
  return rows.map((r) => {
    const b = (r.branches ?? null) as Row | null
    const p = (b?.projects ?? null) as Row | null
    return {
      id: r.id as string, created_at: r.created_at as string, body: r.body as string,
      branch_id: r.branch_id as string, branch_name: (b?.name as string) ?? 'Projet',
      project_id: (b?.project_id as string) ?? null, project_slug: (p?.slug as string) ?? null, project_name: (p?.name as string) ?? null,
      author_id: r.user_id as string, author: nameOf(byId.get(r.user_id as string)),
      mentioned: ((r.mentions as string[] | null) ?? []).includes(uid),
    }
  })
}

export const unreadCount = (items: NotifItem[], readAt: string | null) => items.filter((n) => !readAt || n.created_at > readAt).length

/** « il y a 5 min », « hier »… */
export function ago(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 60) return 'à l’instant'
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`
  if (s < 86400) return `il y a ${Math.round(s / 3600)} h`
  if (s < 172800) return 'hier'
  return `il y a ${Math.round(s / 86400)} j`
}
