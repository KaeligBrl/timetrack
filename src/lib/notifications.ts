// Centre de notifications : commentaires sur mes projets assignés + mentions + mes commentaires traités + temps alloué.
// + fins d'accompagnement. Copie identique dans desktop-windows (le client Supabase est passé en paramètre).

import { longDate, remaining } from './renewal'

export type NotifItem = {
  id: string; created_at: string; body: string
  branch_id: string; branch_name: string; project_id: string | null; project_slug: string | null; project_name: string | null
  author_id: string; author: string; mentioned: boolean
  /** `resolved` : quelqu'un a marqué mon commentaire comme traité (created_at = date du traitement). `alert` : rappel automatique, avec son titre et son icône. */
  kind: 'comment' | 'resolved' | 'alert'
  title?: string; icon?: string
  /** Ouvre To Do › Accompagnements plutôt qu'un projet. */
  accompaniment?: boolean
}

type Row = Record<string, unknown>
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = { from: (t: string) => any; rpc?: (fn: string) => any }

const nameOf = (p: Row | undefined) =>
  [p?.first_name].filter(Boolean).join(' ') || (p?.full_name as string) || (p?.email as string) || 'Quelqu’un'

const hours = (s: number) => `${(Math.round(s / 360) / 10).toLocaleString('fr-FR')} h`
const alertOf = (r: Row, title: string, icon: string, body: string): NotifItem => ({
  id: r.id as string, created_at: r.created_at as string, body, title, icon, kind: 'alert',
  branch_id: r.branch_id as string, branch_name: r.branch_name as string,
  project_id: r.project_id as string, project_slug: (r.project_slug as string) ?? null, project_name: r.project_name as string,
  author_id: '', author: '', mentioned: false,
})

/** Projets assignés ayant atteint 80 % ou 100 % de leur temps (calculé par la base). */
async function loadBudgetAlerts(db: Client): Promise<NotifItem[]> {
  if (!db.rpc) return []
  const { data } = await db.rpc('get_budget_alerts')
  return ((data ?? []) as Row[]).map((r) => {
    const used = Number(r.logged_seconds), total = Number(r.allocated_seconds)
    const full = Number(r.threshold) === 100
    return alertOf(r, full ? 'Temps alloué atteint' : '80 % du temps alloué', full ? '🔴' : '🟠',
      `${hours(used)} passées sur ${hours(total)}${r.monthly ? ' ce mois-là' : ''} (${Math.floor((used / total) * 100)} %)`)
  })
}

/** Accompagnements assignés qui se terminent bientôt (30 jours, 7 jours, jour même). */
async function loadRenewalAlerts(db: Client): Promise<NotifItem[]> {
  if (!db.rpc) return []
  const { data } = await db.rpc('get_renewal_alerts')
  return ((data ?? []) as Row[]).map((r) => {
    const due = r.due_date as string, left = remaining(due)
    return { accompaniment: true, ...alertOf(r, left.days < 0 ? 'Accompagnement terminé' : `Accompagnement : fin ${left.label}`, '🔁',
      left.days < 0 ? `Fini le ${longDate(due)}. Prolonge-le ou classe-le terminé.` : `Jusqu’au ${longDate(due)}. Pense à le renouveler avec le client.`) }
  })
}

/** Rappels automatiques : temps alloué et fins d'accompagnement. */
export async function loadAlerts(db: Client): Promise<NotifItem[]> {
  return (await Promise.all([loadBudgetAlerts(db), loadRenewalAlerts(db)])).flat()
}

/** Derniers commentaires des autres sur mes projets assignés ou qui me mentionnent (les plus récents d'abord). */
export async function loadNotifications(db: Client, uid: string, opts: { since?: string; limit?: number } = {}): Promise<NotifItem[]> {
  const [comments, alerts] = await Promise.all([loadComments(db, uid, opts), loadAlerts(db)])
  return [...comments, ...alerts.filter((n) => !opts.since || n.created_at > opts.since)]
    .sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, opts.limit ?? 40)
}

async function loadComments(db: Client, uid: string, opts: { since?: string; limit?: number }): Promise<NotifItem[]> {
  const { data: assigned } = await db.from('branch_assignments').select('branch_id').eq('user_id', uid)
  // Projets suivis : assignés + ceux où j'ai déjà commenté (pour recevoir les réponses)
  const { data: mine } = await db.from('branch_comments').select('branch_id').eq('user_id', uid)
  const ids = [...new Set([...((assigned ?? []) as Row[]), ...((mine ?? []) as Row[])].map((a) => a.branch_id as string))]
  const filter = ids.length ? `branch_id.in.(${ids.join(',')}),mentions.cs.{${uid}}` : `mentions.cs.{${uid}}`
  let q = db.from('branch_comments')
    .select('id, branch_id, user_id, body, created_at, mentions, branches(name, project_id, projects(name, slug))')
    .or(filter).neq('user_id', uid)
  if (opts.since) q = q.gt('created_at', opts.since)
  // Mes commentaires traités par quelqu'un d'autre
  let rq = db.from('branch_comments')
    .select('id, branch_id, body, resolved_at, resolved_by, branches(name, project_id, projects(name, slug))')
    .eq('user_id', uid).not('resolved_by', 'is', null).neq('resolved_by', uid)
  if (opts.since) rq = rq.gt('resolved_at', opts.since)
  const [{ data }, { data: rdata }] = await Promise.all([
    q.order('created_at', { ascending: false }).limit(opts.limit ?? 40),
    rq.order('resolved_at', { ascending: false }).limit(opts.limit ?? 40),
  ])
  const rows = [
    ...((data ?? []) as Row[]).map((r) => ({ ...r, kind: 'comment' })),
    ...((rdata ?? []) as Row[]).filter((r) => r.resolved_at).map((r) => ({ ...r, user_id: r.resolved_by, created_at: r.resolved_at, mentions: null, kind: 'resolved' })),
  ].sort((a: Row, b: Row) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, opts.limit ?? 40) as Row[]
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
      kind: r.kind as NotifItem['kind'],
    }
  })
}

/** État du centre : « tout lu » / « tout supprimé » (dates) et choix par notification. */
export type NotifState = { readAt: string | null; clearedAt: string | null; read: Set<string>; dismissed: Set<string> }
export const emptyState = (): NotifState => ({ readAt: null, clearedAt: null, read: new Set(), dismissed: new Set() })

export async function loadNotifState(db: Client, uid: string): Promise<NotifState> {
  const [{ data: p }, { data: rows }] = await Promise.all([
    db.from('profiles').select('notifications_read_at, notifications_cleared_at').eq('id', uid).maybeSingle(),
    db.from('notification_states').select('comment_id, read, dismissed').eq('user_id', uid),
  ])
  const r = (rows ?? []) as Row[]
  return {
    readAt: (p?.notifications_read_at as string | null) ?? null, clearedAt: (p?.notifications_cleared_at as string | null) ?? null,
    read: new Set(r.filter((x) => x.read).map((x) => x.comment_id as string)),
    dismissed: new Set(r.filter((x) => x.dismissed).map((x) => x.comment_id as string)),
  }
}

export const isVisible = (n: NotifItem, st: NotifState) => !st.dismissed.has(n.id) && (!st.clearedAt || n.created_at > st.clearedAt)
export const isUnread = (n: NotifItem, st: NotifState) => !st.read.has(n.id) && (!st.readAt || n.created_at > st.readAt)
export const visibleItems = (items: NotifItem[], st: NotifState) => items.filter((n) => isVisible(n, st))
export const unreadCount = (items: NotifItem[], st: NotifState) => visibleItems(items, st).filter((n) => isUnread(n, st)).length

/** Écrit l'état d'une notification (lu / supprimé). */
export async function setNotifState(db: Client, uid: string, commentId: string, patch: { read?: boolean; dismissed?: boolean }) {
  await db.from('notification_states').upsert({ user_id: uid, comment_id: commentId, ...patch }, { onConflict: 'user_id,comment_id' })
}
/** Tout lu (`read`) ou tout supprimé (`clear`) jusqu'à maintenant. */
export async function markAll(db: Client, uid: string, what: 'read' | 'clear'): Promise<string> {
  const now = new Date().toISOString()
  await db.from('profiles').update(what === 'read' ? { notifications_read_at: now } : { notifications_cleared_at: now, notifications_read_at: now }).eq('id', uid)
  return now
}

/** « il y a 5 min », « hier »… */
export function ago(iso: string, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 60) return 'à l’instant'
  if (s < 3600) return `il y a ${Math.round(s / 60)} min`
  if (s < 86400) return `il y a ${Math.round(s / 3600)} h`
  if (s < 172800) return 'hier'
  return `il y a ${Math.round(s / 86400)} j`
}
