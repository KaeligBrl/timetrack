import { withUnlock } from './vault-lock'
import { dayRange, freeSlotStart, type Busy } from './free-slot'
import { WEB_URL } from './config'
import { AVATAR_BUCKET, avatarPath } from './avatar'
import { supabase, rpcFetch } from './supabase'
import type {
  ActiveTimer, Branch, BranchAssignment, BranchComment, BranchEntry, BranchNote, CalendarEntry, HistoryRow,
  Member, Preferences, Project, ProjectTimeSummary,
} from './types'
import { displayName } from './types'
import type { Accompaniment } from './renewal'
import { DEFAULT_PLACES, type Appointment, type PlaceOpt, type Quote } from './todo'
import { DEFAULT_PRIOS, DEFAULT_STATUSES, type ClientOpt, type PrioOpt, type StatusOpt, type Task, type TaskStatus } from './tasks'

type Row = Record<string, unknown>

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data as T
}

export async function getUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getSession()
  return data.session?.user.id ?? null
}

// ── Profil ────────────────────────────────────────────────────────────────────

export async function getProfile(): Promise<Member | null> {
  const uid = await getUserId()
  if (!uid) return null
  const rows = check(await supabase.from('profiles').select('id, first_name, last_name, full_name, email, color, avatar_url').eq('id', uid).limit(1))
  return (rows as Member[])[0] ?? null
}

export async function updateProfile(firstName: string, lastName: string) {
  const uid = await getUserId()
  if (!uid) return
  const full = [firstName, lastName].filter(Boolean).join(' ')
  check(await supabase.from('profiles').update({ first_name: firstName, last_name: lastName, full_name: full }).eq('id', uid))
}

/** Envoie la photo (déjà recadrée) dans « avatars/<uid>/… » et l'enregistre sur le profil ; null = retirer. */
export async function setAvatar(blob: Blob | null): Promise<string | null> {
  const uid = await getUserId()
  if (!uid) return null
  let url: string | null = null
  if (blob) {
    const path = avatarPath(uid)
    const { error } = await supabase.storage.from(AVATAR_BUCKET).upload(path, blob, { contentType: 'image/jpeg', upsert: true })
    if (error) throw error
    url = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl
  }
  check(await supabase.from('profiles').update({ avatar_url: url }).eq('id', uid))
  return url
}

export async function updateProfileColor(color: string | null) {
  const uid = await getUserId()
  if (!uid) return
  check(await supabase.from('profiles').update({ color }).eq('id', uid))
}

export async function getAllUsers(): Promise<Member[]> {
  return check(await supabase.from('profiles').select('id, first_name, last_name, full_name, email, color').order('full_name')) as Member[]
}

/** Paramètres › Équipe : crée un compte via le site (la clé d'administration n'est que côté serveur). */
export async function createMember(input: { first_name: string; last_name: string; email: string; password: string }) {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Non connecté')
  // Requête faite côté natif (plugin HTTP) : la vue web de l'app bloque les appels vers un autre site.
  const { fetch: nativeFetch } = await import('@tauri-apps/plugin-http')
  const res = await nativeFetch(`${WEB_URL}/api/admin/create-user`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(input),
  })
  const body = await res.json().catch(() => ({})) as { error?: string }
  if (!res.ok || body.error) throw new Error(body.error ?? `Erreur ${res.status}`)
}

export type TeamStatus = { user_id: string; is_admin: boolean; has_mfa: boolean | null }
export const getTeamStatus = async () => ((await rpcFetch('team_status', {})) ?? []) as TeamStatus[]
export const setAdmin = (userId: string, admin: boolean) => rpcFetch('set_admin', { p_user_id: userId, p_admin: admin })

/** Téléphone perdu : retire la double authentification d'un collègue (admins). */
export const resetMfa = (userId: string) => sitePost('/api/admin/reset-mfa', { user_id: userId })

export async function deleteUser(userId: string) {
  await rpcFetch('admin_delete_user', { p_user_id: userId })
}

// ── Préférences ───────────────────────────────────────────────────────────────

export const DEFAULT_PREFS: Preferences = { week_start: 'monday', week_end: 'friday', day_start: '08:30', day_end: '17:00', pause_start: null, pause_end: null, taux_horaire: null }

export async function getPreferences(): Promise<Preferences> {
  try {
    const data = await rpcFetch('get_preferences', {})
    const row = Array.isArray(data) ? data[0] : data
    if (!row || row.week_start == null) return DEFAULT_PREFS
    return {
      week_start: row.week_start ?? 'monday',
      week_end: row.week_end ?? 'friday',
      day_start: row.day_start ?? '08:30',
      day_end: row.day_end ?? '17:00',
      pause_start: row.pause_start ?? null,
      pause_end: row.pause_end ?? null,
      taux_horaire: row.taux_horaire ?? null,
    }
  } catch {
    return DEFAULT_PREFS
  }
}

export async function savePreferences(p: Preferences) {
  await rpcFetch('save_preferences', {
    p_theme: 'system', p_date_format: 'fr',
    p_week_start: p.week_start, p_week_end: p.week_end,
    p_day_start: p.day_start, p_day_end: p.day_end,
    p_taux_horaire: p.taux_horaire,
    p_pause_start: p.pause_start ?? '', p_pause_end: p.pause_end ?? '',
  })
}

// ── Clients ───────────────────────────────────────────────────────────────────

const PROJECT_COLS = 'id, name, slug, status, color, completed_at, budget_ht, share_token, tjm, contact_name, contact_email, contact_phone, client_notes, no_budget'

export async function getProjects(): Promise<Project[]> {
  // Seulement les clients dont je suis membre (comme le web) : un client créé
  // depuis la liste des tâches n'apparaît pas dans le timer de son créateur.
  const uid = await getUserId()
  if (!uid) return []
  const rows = check(await supabase.from('projects').select(`${PROJECT_COLS}, me:project_members!inner(user_id)`)
    .eq('me.user_id', uid).in('status', ['active', 'completed']).order('name')) as (Project & { me?: unknown })[]
  return rows.map(({ me: _me, ...p }) => p as Project)
}

export async function getAllProjects(): Promise<Project[]> {
  // Tous statuts, mais seulement les clients du timer (dont je suis membre) :
  // les clients créés pour la liste des tâches n'y apparaissent pas.
  const uid = await getUserId()
  if (!uid) return []
  const rows = check(await supabase.from('projects').select(`${PROJECT_COLS}, me:project_members!inner(user_id)`)
    .eq('me.user_id', uid).order('name')) as (Project & { me?: unknown })[]
  return rows.map(({ me: _me, ...p }) => p as Project)
}

export async function getProjectTimeSummary(projectId: string): Promise<ProjectTimeSummary | null> {
  const data = await rpcFetch('get_project_time_summary', { p_project_id: projectId })
  return (Array.isArray(data) ? data[0] : data) ?? null
}

export async function createProject(name: string, slug: string, color: string | null, budgetHt: number | null, memberIds: string[] = []): Promise<string | null> {
  const uid = await getUserId()
  if (!uid) throw new Error('Non connecté')
  // Homonyme caché (archivé ou sans toi) : on le reprend au lieu de bloquer.
  const claimed = await rpcFetch('claim_homonym_client', { p_name: name, p_member_ids: memberIds })
    .catch((e: Error) => { const m = /"message":"([^"]+)"/.exec(e.message); throw new Error(m ? m[1] : e.message) })
  if (claimed) return claimed as string
  const body: Row = { name, slug, status: 'active', created_by: uid }
  if (color) body.color = color
  if (budgetHt != null) body.budget_ht = budgetHt
  const rows = check(await supabase.from('projects').insert(body).select('id')) as { id: string }[]
  const id = rows[0]?.id
  if (id) {
    // La base peut déjà avoir ajouté le créateur (trigger) : on ignore les doublons.
    const ids = Array.from(new Set([uid, ...memberIds]))
    check(await supabase
      .from('project_members')
      .upsert(ids.map(user_id => ({ project_id: id, user_id })), { onConflict: 'project_id,user_id', ignoreDuplicates: true }))
  }
  return id ?? null
}

export async function updateProject(projectId: string, name: string, color: string | null) {
  check(await supabase.from('projects').update({ name, color }).eq('id', projectId))
}

export async function setProjectStatus(projectId: string, status: string) {
  check(await supabase.from('projects').update({ status }).eq('id', projectId))
}

export async function setClientNoBudget(projectId: string, value: boolean): Promise<void> {
  await rpcFetch('set_client_no_budget', { p_project_id: projectId, p_value: value })
    .catch((e: Error) => { const m = /"message":"([^"]+)"/.exec(e.message); throw new Error(m ? m[1] : e.message) })
}

export async function deleteProject(projectId: string) {
  check(await supabase.from('projects').delete().eq('id', projectId))
}

export async function completeProject(projectId: string) {
  await rpcFetch('complete_project', { p_project_id: projectId })
}

export async function reactivateProject(projectId: string) {
  await rpcFetch('reactivate_project', { p_project_id: projectId })
}

// ── Membres ───────────────────────────────────────────────────────────────────

export async function getProjectMembers(projectId: string): Promise<Member[]> {
  const rows = check(await supabase.from('project_members').select('user_id').eq('project_id', projectId)) as { user_id: string }[]
  const ids = rows.map(r => r.user_id)
  if (!ids.length) return []
  return check(await supabase.from('profiles').select('id, first_name, last_name, full_name, email, color').in('id', ids).order('last_name')) as Member[]
}

export async function addProjectMember(projectId: string, userId: string) {
  check(await supabase.from('project_members').insert({ project_id: projectId, user_id: userId }))
}

export async function removeProjectMember(projectId: string, userId: string) {
  check(await supabase.from('project_members').delete().eq('project_id', projectId).eq('user_id', userId))
}

export async function assignUserToBranch(branchId: string, userId: string) {
  check(await supabase.from('branch_assignments').insert({ branch_id: branchId, user_id: userId }))
}

export async function unassignUserFromBranch(branchId: string, userId: string) {
  check(await supabase.from('branch_assignments').delete().eq('branch_id', branchId).eq('user_id', userId))
}

// ── Projets ────────────────────────────────────────────────────────────────────

export async function getBranchesWithStats(projectId: string): Promise<Branch[]> {
  const raw = check(await supabase
    .from('branches')
    .select('id, name, project_id, allocated_hours, allocation_period, color, budget_ht, status, completed_at, due_date, ai_site, branch_assignments(user_id, profiles(first_name, last_name, full_name, color))')
    .eq('project_id', projectId)
    .order('name')) as Row[]
  const ids = raw.map(b => b.id as string)
  const secs: Record<string, number> = {}
  const monthSecs: Record<string, number> = {}
  const aiSecs: Record<string, number> = {}
  const monthStart = startOfMonth().getTime()
  if (ids.length) {
    const entries = check(await supabase.from('time_entries').select('branch_id, started_at, duration_seconds').in('branch_id', ids).not('ended_at', 'is', null)) as { branch_id: string; started_at: string; duration_seconds: number | null }[]
    for (const e of entries) {
      secs[e.branch_id] = (secs[e.branch_id] ?? 0) + (e.duration_seconds ?? 0)
      if (new Date(e.started_at).getTime() >= monthStart) monthSecs[e.branch_id] = (monthSecs[e.branch_id] ?? 0) + (e.duration_seconds ?? 0)
    }
  }
  if (ids.length) {
    const ai = check(await supabase.from('ai_entries').select('branch_id, duration_seconds').in('branch_id', ids)) as { branch_id: string; duration_seconds: number }[]
    for (const e of ai) aiSecs[e.branch_id] = (aiSecs[e.branch_id] ?? 0) + e.duration_seconds
  }
  return raw.map(b => ({
    id: b.id as string,
    name: b.name as string,
    project_id: b.project_id as string,
    allocated_hours: Number(b.allocated_hours ?? 0),
    allocation_period: b.allocation_period === 'monthly' ? 'monthly' : 'total',
    color: (b.color as string | null) ?? null,
    budget_ht: b.budget_ht == null ? null : Number(b.budget_ht),
    status: (b.status as string) ?? 'active',
    completed_at: (b.completed_at as string | null) ?? null,
    due_date: (b.due_date as string | null) ?? null,
    ai_site: (b.ai_site as string | null) ?? null,
    logged_seconds: secs[b.id as string] ?? 0,
    month_logged_seconds: monthSecs[b.id as string] ?? 0,
    ai_seconds: aiSecs[b.id as string] ?? 0,
    branch_assignments: (b.branch_assignments as BranchAssignment[]) ?? [],
  }))
}

export function startOfMonth(d = new Date()): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1)
}

export async function getBranchesSimple(projectId: string): Promise<{ id: string; name: string; status: string }[]> {
  return check(await supabase.from('branches').select('id, name, status').eq('project_id', projectId).order('name')) as { id: string; name: string; status: string }[]
}

export async function createBranch(projectId: string, name: string, allocatedHours: number, color: string | null, budgetHt: number | null, period: 'total' | 'monthly' = 'total'): Promise<string> {
  const body: Row = { project_id: projectId, name, allocated_hours: allocatedHours, allocation_period: period }
  if (color) body.color = color
  if (budgetHt != null) body.budget_ht = budgetHt
  const rows = check(await supabase.from('branches').insert(body).select('id')) as { id: string }[]
  if (!rows[0]) throw new Error('ID de projet introuvable')
  return rows[0].id
}

export async function updateBranch(branchId: string, name: string, allocatedHours: number, color: string | null, period: 'total' | 'monthly' = 'total') {
  check(await supabase.from('branches').update({ name, allocated_hours: allocatedHours, color, allocation_period: period }).eq('id', branchId))
}

export async function updateBranchColor(branchId: string, color: string | null) {
  check(await supabase.from('branches').update({ color }).eq('id', branchId))
}

export async function updateBranchBudget(branchId: string, budgetHt: number | null) {
  await rpcFetch('update_branch_budget', { p_branch_id: branchId, p_budget_ht: budgetHt })
}

export async function completeBranch(branchId: string) {
  await rpcFetch('set_branch_status', { p_branch_id: branchId, p_status: 'completed' })
}

export async function reactivateBranch(branchId: string) {
  await rpcFetch('set_branch_status', { p_branch_id: branchId, p_status: 'active' })
}

export async function deleteBranch(branchId: string) {
  check(await supabase.from('branches').delete().eq('id', branchId))
}

// ── Entrées de temps ──────────────────────────────────────────────────────────

export async function getProjectHistory(projectId: string): Promise<HistoryRow[]> {
  const rows = check(await supabase
    .from('time_entries')
    .select('id, started_at, ended_at, duration_seconds, branches!inner(id, name, project_id), profiles(id, full_name, email)')
    .eq('branches.project_id', projectId)
    .not('ended_at', 'is', null)
    .order('started_at', { ascending: false })
    .limit(100)) as Row[]
  return rows.map(e => {
    const b = e.branches as Row | null
    const p = e.profiles as Row | null
    return {
      id: e.id as string,
      started_at: e.started_at as string,
      duration_seconds: durationOf(e),
      branch_name: (b?.name as string) ?? '—',
      user_name: (p?.full_name as string) || (p?.email as string) || '—',
    }
  })
}

export async function getEntriesForBranch(branchId: string): Promise<BranchEntry[]> {
  const rows = check(await supabase
    .from('time_entries')
    .select('id, started_at, ended_at, duration_seconds, user_id, note, profiles(full_name, email)')
    .eq('branch_id', branchId)
    .not('ended_at', 'is', null)
    .order('started_at', { ascending: false })) as Row[]
  return rows.map(e => {
    const p = e.profiles as Row | null
    return {
      id: e.id as string,
      started_at: e.started_at as string,
      ended_at: (e.ended_at as string | null) ?? null,
      duration_seconds: durationOf(e),
      user_name: (p?.full_name as string) || (p?.email as string) || '—',
      user_id: e.user_id as string,
      note: (e.note as string | null) ?? null,
    }
  })
}

export async function getCalendarEntries(from: Date, to: Date, ownOnly: boolean, projectId?: string): Promise<CalendarEntry[]> {
  let q = supabase
    .from('time_entries')
    .select('id, branch_id, user_id, started_at, ended_at, duration_seconds, note, branches!inner(id, name, project_id, color, projects(id, name, slug)), profiles(first_name, last_name, full_name, email, color)')
    .gte('started_at', from.toISOString())
    .lte('started_at', to.toISOString())
    .not('ended_at', 'is', null)
    .order('started_at', { ascending: true })
  if (ownOnly) {
    const uid = await getUserId()
    if (uid) q = q.eq('user_id', uid)
  }
  if (projectId) q = q.eq('branches.project_id', projectId)
  const rows = check(await q) as Row[]
  return rows.map(e => {
    const b = e.branches as Row | null
    const p = b?.projects as Row | null
    return {
      id: e.id as string,
      branch_id: e.branch_id as string,
      started_at: new Date(e.started_at as string),
      ended_at: new Date(e.ended_at as string),
      duration_seconds: durationOf(e),
      branch_name: (b?.name as string) ?? '—',
      branch_color: (b?.color as string | null) ?? null,
      project_name: (p?.name as string) ?? '—',
      user_id: e.user_id as string,
      user_name: displayName(e.profiles as Row | null, 'Membre'),
      user_color: ((e.profiles as Row | null)?.color as string | null) ?? null,
      note: (e.note as string | null) ?? null,
    }
  })
}

export async function getRecentEntries(): Promise<{ started_at: Date; duration_seconds: number }[]> {
  const uid = await getUserId()
  let q = supabase
    .from('time_entries')
    .select('id, started_at, ended_at, duration_seconds')
    .not('ended_at', 'is', null)
    .order('started_at', { ascending: false })
    .limit(500)
  if (uid) q = q.eq('user_id', uid)
  const rows = check(await q) as Row[]
  return rows.map(e => ({ started_at: new Date(e.started_at as string), duration_seconds: durationOf(e) }))
}

export async function getActiveTimer(): Promise<ActiveTimer | null> {
  const uid = await getUserId()
  if (!uid) return null
  const rows = check(await supabase
    .from('time_entries')
    .select('id, branch_id, started_at, note, branches(name, projects(name, no_budget))')
    .eq('user_id', uid)
    .is('ended_at', null)
    .limit(1)) as Row[]
  const e = rows[0]
  if (!e) return null
  const b = e.branches as Row | null
  const p = b?.projects as Row | null
  return {
    id: e.id as string,
    branch_id: e.branch_id as string,
    started_at: e.started_at as string,
    branch_name: (b?.name as string) ?? '—',
    project_name: (p?.name as string) ?? '',
    note: (e.note as string | null) ?? null,
    no_budget: !!p?.no_budget,
  }
}

export async function startTimer(branchId: string) {
  await rpcFetch('start_timer', { p_branch_id: branchId })
}

export async function stopTimer() {
  await rpcFetch('stop_timer', {})
}

export async function createManualEntry(branchId: string, start: Date, end: Date) {
  await rpcFetch('create_manual_time_entry', { p_branch_id: branchId, p_started_at: start.toISOString(), p_ended_at: end.toISOString() })
}

/** Ajout « en durée » : placé sur le premier créneau libre du jour (plusieurs ajouts possibles). */
export async function createManualDuration(branchId: string, day: Date, seconds: number) {
  const uid = await getUserId()
  const { from, to } = dayRange(day)
  const busy = check(await supabase.from('time_entries').select('started_at, ended_at').eq('is_ai', false).eq('user_id', uid ?? '').lt('started_at', to).or(`ended_at.is.null,ended_at.gt.${from}`)) as Busy[]
  const start = freeSlotStart(day, seconds, busy)
  await createManualEntry(branchId, start, new Date(start.getTime() + seconds * 1000))
}

export async function updateTimeEntryRange(entryId: string, start: Date, end: Date) {
  await rpcFetch('update_time_entry_range', { p_entry_id: entryId, p_started_at: start.toISOString(), p_ended_at: end.toISOString() })
}

export async function extendTimeEntry(entryId: string, end: Date) {
  await rpcFetch('extend_time_entry', { entry_id: entryId, new_ended_at: end.toISOString() })
}

export async function deleteTimeEntry(entryId: string) {
  const uid = await getUserId()
  if (!uid) return
  check(await supabase.from('time_entries').delete().eq('id', entryId).eq('user_id', uid))
}

function durationOf(e: Row): number {
  const d = e.duration_seconds as number | null
  if (d && d > 0) return d
  if (e.ended_at && e.started_at) {
    return Math.max(0, Math.floor((new Date(e.ended_at as string).getTime() - new Date(e.started_at as string).getTime()) / 1000))
  }
  return 0
}

export interface ProjectEntry {
  branch_id: string
  user_id: string | null
  user_name: string
  started_at: string
  duration_seconds: number
  note: string | null
}

/** Toutes les sessions terminées d'un client (sans limite), pour l'export PDF. */
export async function getProjectEntries(projectId: string): Promise<ProjectEntry[]> {
  const rows = check(await supabase
    .from('time_entries')
    .select('started_at, ended_at, duration_seconds, note, user_id, branches!inner(id, project_id), profiles(first_name, last_name, full_name, email)')
    .eq('branches.project_id', projectId)
    .not('ended_at', 'is', null)
    .order('started_at', { ascending: true })) as Row[]
  return rows.map(e => {
    const b = e.branches as Row
    const p = e.profiles as { first_name?: string | null; last_name?: string | null; full_name?: string | null; email?: string | null } | null
    return {
      branch_id: b.id as string,
      user_id: (e.user_id as string) ?? null,
      user_name: displayName(p, 'Utilisateur'),
      started_at: e.started_at as string,
      duration_seconds: durationOf(e),
      note: (e.note as string | null) ?? null,
    }
  })
}

// ── Fiche client ────────────────────────────────────────────────────

export async function setProjectClientInfo(projectId: string, info: { tjm: number | null; contact_name: string; contact_email: string; contact_phone: string; client_notes: string }): Promise<void> {
  await rpcFetch('set_project_client_info', {
    p_project_id: projectId, p_tjm: info.tjm, p_contact_name: info.contact_name,
    p_contact_email: info.contact_email, p_contact_phone: info.contact_phone, p_notes: info.client_notes,
  })
}

/** Active / coupe le lien de suivi client ; renvoie le jeton (null si coupé). */
export async function setProjectShare(projectId: string, enable: boolean): Promise<string | null> {
  const token = await rpcFetch('set_project_share', { p_project_id: projectId, p_enable: enable })
  return (token as string | null) ?? null
}

// ── Échéances, notes, commentaires ────────────────────────────────────────────

export async function setBranchDueDate(branchId: string, due: string | null): Promise<void> {
  await rpcFetch('set_branch_due_date', { p_branch_id: branchId, p_due_date: due })
}

export async function setEntryNote(entryId: string, note: string): Promise<void> {
  await rpcFetch('set_entry_note', { p_entry_id: entryId, p_note: note })
}

export async function getComments(branchId: string): Promise<BranchComment[]> {
  const rows = check(await supabase.from('branch_comments').select('id, user_id, body, created_at, parent_id, edited_at, resolved_at, resolved_by').eq('branch_id', branchId).order('created_at')) as Row[]
  const uids = [...new Set(rows.flatMap(r => [r.user_id as string, r.resolved_by as string | null]).filter((x): x is string => !!x))]
  const profs = uids.length ? check(await supabase.from('profiles').select('id, first_name, last_name, full_name, email, color').in('id', uids)) as Row[] : []
  const byId = new Map(profs.map(p => [p.id as string, p]))
  return rows.map(r => {
    const p = byId.get(r.user_id as string) ?? null
    return {
      id: r.id as string, user_id: r.user_id as string, body: r.body as string, created_at: r.created_at as string,
      parent_id: (r.parent_id as string | null) ?? null, edited_at: (r.edited_at as string | null) ?? null,
      resolved_at: (r.resolved_at as string | null) ?? null,
      resolved_by_name: r.resolved_by ? displayName(byId.get(r.resolved_by as string) ?? null, 'Membre') : null,
      user_name: displayName(p, 'Membre'), user_color: (p?.color as string | null) ?? null,
    }
  })
}

/** Notes d'un projet : informatives, sans rien à traiter ni notification. */
export async function getNotes(branchId: string): Promise<BranchNote[]> {
  const rows = check(await supabase.from('branch_notes').select('id, user_id, body, created_at, edited_at').eq('branch_id', branchId).order('created_at')) as Omit<BranchNote, 'user_name' | 'user_color'>[]
  const uids = [...new Set(rows.map(r => r.user_id))]
  const profs = uids.length ? check(await supabase.from('profiles').select('id, first_name, last_name, full_name, email, color').in('id', uids)) as Row[] : []
  return rows.map(r => {
    const p = profs.find(x => x.id === r.user_id) ?? null
    return { ...r, user_name: displayName(p, 'Membre'), user_color: (p?.color as string | null) ?? null }
  })
}

export async function addNote(branchId: string, body: string): Promise<void> {
  check(await supabase.from('branch_notes').insert({ branch_id: branchId, body }))
}

export async function updateNote(id: string, body: string): Promise<void> {
  check(await supabase.from('branch_notes').update({ body, edited_at: new Date().toISOString() }).eq('id', id))
}

export async function deleteNote(id: string): Promise<void> {
  check(await supabase.from('branch_notes').delete().eq('id', id))
}

/** Commentaires des autres postés depuis `since` sur les projets où je suis assigné(e). */
export async function getNewCommentsForMe(since: string): Promise<{ id: string; created_at: string; body: string; branch_name: string; author: string; mentioned: boolean; resolved: boolean }[]> {
  const uid = await getUserId()
  if (!uid) return []
  const assigned = check(await supabase.from('branch_assignments').select('branch_id, branches(name)').eq('user_id', uid)) as Row[]
  const names = new Map(assigned.map(a => [a.branch_id as string, ((a.branches as Row | null)?.name as string) ?? 'Projet']))
  // Aussi les projets où j'ai déjà commenté : je reçois les réponses même sans être assigné(e)
  const mine = check(await supabase.from('branch_comments').select('branch_id').eq('user_id', uid)) as Row[]
  const ids = [...new Set([...names.keys(), ...mine.map(m => m.branch_id as string)])]
  const filter = ids.length ? `branch_id.in.(${ids.join(',')}),mentions.cs.{${uid}}` : `mentions.cs.{${uid}}`
  const rows = check(await supabase.from('branch_comments').select('id, branch_id, user_id, body, created_at, mentions, branches(name)')
    .or(filter).neq('user_id', uid).gt('created_at', since).order('created_at')) as Row[]
  // Mes commentaires traités par quelqu'un d'autre depuis `since`
  const resolved = (check(await supabase.from('branch_comments').select('id, branch_id, body, resolved_at, resolved_by, branches(name)')
    .eq('user_id', uid).not('resolved_by', 'is', null).neq('resolved_by', uid).gt('resolved_at', since)) as Row[])
    .map(r => ({ ...r, user_id: r.resolved_by, created_at: r.resolved_at, mentions: null, resolved: true }))
  rows.push(...resolved)
  rows.sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))
  if (!rows.length) return []
  const uids = [...new Set(rows.map(r => r.user_id as string))]
  const profs = check(await supabase.from('profiles').select('id, first_name, last_name, full_name, email').in('id', uids)) as Row[]
  const byId = new Map(profs.map(p => [p.id as string, p]))
  return rows.map(r => ({
    id: r.id as string, created_at: r.created_at as string, body: r.body as string,
    branch_name: names.get(r.branch_id as string) ?? ((r.branches as Row | null)?.name as string) ?? 'Projet',
    author: displayName(byId.get(r.user_id as string) ?? null, 'Quelqu\'un'),
    mentioned: ((r.mentions as string[] | null) ?? []).includes(uid),
    resolved: r.resolved === true,
  }))
}

/** Personnes assignées à un projet (pour les @mentions). */
export async function getBranchAssignees(branchId: string): Promise<{ id: string; name: string; color: string | null }[]> {
  const rows = check(await supabase.from('branch_assignments').select('user_id, profiles(first_name, last_name, full_name, email, color)').eq('branch_id', branchId)) as Row[]
  return rows.map(r => ({ id: r.user_id as string, name: displayName(r.profiles as Row | null, 'Membre'), color: ((r.profiles as Row | null)?.color as string | null) ?? null }))
}

export async function addComment(branchId: string, body: string, parentId: string | null = null, mentions: string[] = []): Promise<void> {
  const row: Row = { branch_id: branchId, body }
  if (mentions.length) row.mentions = mentions
  if (parentId) row.parent_id = parentId
  check(await supabase.from('branch_comments').insert(row))
}

export async function setCommentResolved(id: string, resolved: boolean): Promise<void> {
  await rpcFetch('set_comment_resolved', { p_comment_id: id, p_resolved: resolved })
}

export async function updateComment(id: string, body: string, mentions: string[] = []): Promise<void> {
  check(await supabase.from('branch_comments').update({ body, mentions, edited_at: new Date().toISOString() }).eq('id', id))
}

export async function deleteComment(id: string): Promise<void> {
  check(await supabase.from('branch_comments').delete().eq('id', id))
}

// ── Vue d'ensemble (alertes, échéances, rapports, charge) ─────────────────────

export interface OverviewBranch {
  id: string
  name: string
  project_id: string
  project_name: string
  project_tjm: number | null
  allocated_hours: number
  budget_ht: number | null
  status: string
  due_date: string | null
  logged_seconds: number
  assignees: { id: string; name: string; color: string | null }[]
}

/** Tous les projets visibles, avec leur temps passé total. */
export async function getOverviewBranches(): Promise<OverviewBranch[]> {
  const raw = check(await supabase
    .from('branches')
    .select('id, name, project_id, allocated_hours, budget_ht, status, due_date, projects!inner(name, status, tjm), branch_assignments(user_id, profiles(first_name, last_name, full_name, color))')) as Row[]
  const ids = raw.map(b => b.id as string)
  const secs: Record<string, number> = {}
  for (let i = 0; i < ids.length; i += 200) {
    const part = ids.slice(i, i + 200)
    const entries = check(await supabase.from('time_entries').select('branch_id, started_at, ended_at, duration_seconds').in('branch_id', part)) as Row[]
    for (const e of entries) {
      const d = e.ended_at ? durationOf(e) : Math.floor((Date.now() - new Date(e.started_at as string).getTime()) / 1000)
      secs[e.branch_id as string] = (secs[e.branch_id as string] ?? 0) + d
    }
  }
  return raw.map(b => {
    const p = b.projects as Row
    const asg = (b.branch_assignments as Row[] | null) ?? []
    return {
      id: b.id as string, name: b.name as string, project_id: b.project_id as string,
      project_name: p.name as string, project_tjm: p.tjm == null ? null : Number(p.tjm),
      allocated_hours: Number(b.allocated_hours ?? 0), budget_ht: b.budget_ht == null ? null : Number(b.budget_ht),
      status: (b.status as string) ?? 'active', due_date: (b.due_date as string | null) ?? null,
      logged_seconds: secs[b.id as string] ?? 0,
      assignees: asg.map(a => {
        const pr = a.profiles as Row | null
        return { id: a.user_id as string, name: displayName(pr, 'Membre'), color: (pr?.color as string | null) ?? null }
      }),
    }
  })
}

export interface ReportEntry {
  id: string
  started_at: string
  duration_seconds: number
  note: string | null
  user_id: string
  user_name: string
  branch_id: string
  branch_name: string
  project_id: string
  project_name: string
  project_tjm: number | null
}

/** Sessions terminées entre deux dates (toute l'équipe). */
export async function getReportEntries(from: Date, to: Date): Promise<ReportEntry[]> {
  const rows = check(await supabase
    .from('time_entries')
    .select('id, started_at, ended_at, duration_seconds, note, user_id, branches!inner(id, name, project_id, projects!inner(name, tjm)), profiles(first_name, last_name, full_name, email)')
    .gte('started_at', from.toISOString())
    .lt('started_at', to.toISOString())
    .not('ended_at', 'is', null)
    .order('started_at')) as Row[]
  return rows.map(e => {
    const b = e.branches as Row
    const p = b.projects as Row
    return {
      id: e.id as string, started_at: e.started_at as string, duration_seconds: durationOf(e),
      note: (e.note as string | null) ?? null, user_id: e.user_id as string,
      user_name: displayName(e.profiles as Row | null, 'Membre'),
      branch_id: b.id as string, branch_name: b.name as string,
      project_id: b.project_id as string, project_name: p.name as string,
      project_tjm: p.tjm == null ? null : Number(p.tjm),
    }
  })
}

export async function getMyLoggedSecondsSince(since: Date): Promise<number> {
  const uid = await getUserId()
  if (!uid) return 0
  const rows = check(await supabase.from('time_entries').select('started_at, ended_at, duration_seconds').eq('user_id', uid).gte('started_at', since.toISOString())) as Row[]
  return rows.reduce((s, e) => s + (e.ended_at ? durationOf(e) : 0), 0)
}

// ── Tâches (liste Shebam, séparée du timer) ───────────────────────────────────

export interface TaskPerson { id: string; name: string; color: string | null }

export async function listTasks(): Promise<Task[]> {
  const rows = check(await supabase.from('tasks')
    .select('id, client, subject, status, priority, due_date, notes, created_at, completed_at, position, archived_at, task_members(user_id)')) as Row[]
  return rows.map(r => ({
    id: r.id as string, client: (r.client as string | null) ?? null, subject: r.subject as string,
    status: r.status as TaskStatus, priority: Number(r.priority), position: (r.position as number | null) ?? null, archived_at: (r.archived_at as string | null) ?? null,
    due_date: (r.due_date as string | null) ?? null, notes: (r.notes as string | null) ?? null,
    created_at: r.created_at as string, completed_at: (r.completed_at as string | null) ?? null,
    member_ids: ((r.task_members as { user_id: string }[] | null) ?? []).map(m => m.user_id),
  }))
}

export async function listTeam(): Promise<TaskPerson[]> {
  const rows = check(await supabase.from('profiles').select('id, first_name, last_name, full_name, email, color')) as Row[]
  return rows.map(p => ({ id: p.id as string, name: displayName(p, 'Membre'), color: (p.color as string | null) ?? null }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}

export async function createTask(input: { client?: string | null; subject?: string; member_ids?: string[] }): Promise<string> {
  // Nouvelle tâche en haut de la liste
  const top = check(await supabase.from('tasks').select('position').not('position', 'is', null).order('position').limit(1)) as { position: number }[]
  const position = (top[0]?.position ?? 1) - 1
  const rows = check(await supabase.from('tasks').insert({ subject: input.subject ?? 'Nouvelle tâche', client: input.client ?? null, position }).select('id')) as { id: string }[]
  const id = rows[0]?.id
  if (!id) throw new Error('ID de tâche introuvable')
  if (input.member_ids?.length) await setTaskMembers(id, input.member_ids)
  return id
}

export async function updateTask(id: string, patch: Partial<Omit<Task, 'id' | 'member_ids' | 'created_at' | 'completed_at'>>) {
  check(await supabase.from('tasks').update(patch).eq('id', id))
}

export async function setTaskMembers(id: string, ids: string[]) {
  check(await supabase.from('task_members').delete().eq('task_id', id))
  if (ids.length) check(await supabase.from('task_members').insert(ids.map(user_id => ({ task_id: id, user_id }))))
}

export async function deleteTask(id: string) {
  check(await supabase.from('tasks').delete().eq('id', id))
}


// ── Listes modifiables des tâches (états, prios, clients) ─────────────────────

export interface TaskLists { statuses: StatusOpt[]; prios: PrioOpt[]; clients: ClientOpt[] }
export type TaskListTable = 'task_statuses' | 'task_priorities' | 'task_clients' | 'appointment_places'
const LIST_ID: Record<TaskListTable, string> = { task_statuses: 'key', task_priorities: 'value', task_clients: 'id', appointment_places: 'id' }

export async function getTaskLists(): Promise<TaskLists> {
  const [st, pr, cl] = await Promise.all([
    supabase.from('task_statuses').select('key, label, color, position').order('position'),
    supabase.from('task_priorities').select('value, label, color').order('value'),
    supabase.from('task_clients').select('id, name, color'),
  ])
  return {
    statuses: st.data?.length ? (st.data as StatusOpt[]) : DEFAULT_STATUSES,
    prios: pr.data?.length ? (pr.data as Row[]).map(p => ({ value: Number(p.value), label: p.label as string, color: p.color as string })) : DEFAULT_PRIOS,
    clients: ((cl.data ?? []) as ClientOpt[]).sort((a, b) => a.name.localeCompare(b.name, 'fr')),
  }
}

/** Lieux des rendez-vous (Réglages To Do) ; valeurs par défaut si vide ou absente. */
export async function listPlaces(): Promise<PlaceOpt[]> {
  const { data } = await supabase.from('appointment_places').select('id, emoji, label, position').order('position')
  return data?.length ? (data as PlaceOpt[]) : DEFAULT_PLACES
}

function friendlyListError(e: unknown): Error {
  const m = e instanceof Error ? e.message : String(e)
  if (/foreign key|violates/i.test(m)) return new Error('Impossible : cette valeur est utilisée par des tâches.')
  if (/duplicate|unique/i.test(m)) return new Error('Cette valeur existe déjà.')
  return e instanceof Error ? e : new Error(m)
}

export async function taskListOp(table: TaskListTable, op: 'add' | 'update' | 'delete', id: string | null, data: Record<string, unknown> = {}) {
  try {
    const q = supabase.from(table)
    if (op === 'add') check(await q.insert(data))
    else if (op === 'update') check(await q.update(data).eq(LIST_ID[table], id))
    else check(await q.delete().eq(LIST_ID[table], id))
  } catch (e) { throw friendlyListError(e) }
}

// ── To Do : rendez-vous et devis ──────────────────────────────────────────────

export async function listAppointments(): Promise<Appointment[]> {
  const rows = check(await supabase.from('appointments').select('id, date, time, client, place, subject, notes, keep_upcoming, repeat_weeks, paused, appointment_members(user_id)')) as Row[]
  return rows.map(r => ({
    id: r.id as string, date: r.date as string, time: (r.time as string | null) ?? null, client: (r.client as string | null) ?? null,
    place: (r.place as string | null) ?? null, subject: r.subject as string, notes: (r.notes as string | null) ?? null, keep_upcoming: !!r.keep_upcoming,
    repeat_weeks: (r.repeat_weeks as number | null) ?? null, paused: !!r.paused,
    member_ids: ((r.appointment_members as { user_id: string }[] | null) ?? []).map(m => m.user_id),
  }))
}

export async function listQuotes(): Promise<Quote[]> {
  return check(await supabase.from('quotes').select('id, name, client, status, sent_on, decided_on, notes, created_at')) as Quote[]
}

const blankToNull = (o: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? (v.trim() || null) : v]))

type TodoTable = 'appointments' | 'quotes' | 'accompaniments'

export async function addTodo(table: TodoTable, data: Record<string, unknown>, memberId?: string | null): Promise<string> {
  const rows = check(await supabase.from(table).insert(blankToNull(data)).select('id')) as { id: string }[]
  const id = rows[0]?.id
  if (id && memberId && table === 'accompaniments') check(await supabase.from('accompaniment_members').insert({ accompaniment_id: id, user_id: memberId }))
  if (id && memberId && table === 'appointments') check(await supabase.from('appointment_members').insert({ appointment_id: id, user_id: memberId }))
  return id
}

export async function updateTodo(table: TodoTable, id: string, patch: Record<string, unknown>) {
  check(await supabase.from(table).update(blankToNull(patch)).eq('id', id))
}

export async function deleteTodo(table: TodoTable, id: string) {
  check(await supabase.from(table).delete().eq('id', id))
}

export async function setAppointmentMembers(id: string, ids: string[]) {
  check(await supabase.rpc('set_appointment_members', { p_appointment: id, p_users: ids }))
}

export async function listAccompaniments(): Promise<Accompaniment[]> {
  const rows = check(await supabase.from('accompaniments').select('id, client, subject, months, end_date, notes, ended, accompaniment_members(user_id), appointments(date)')) as Row[]
  return rows.map(({ accompaniment_members, appointments, ...r }) => ({
    ...(r as unknown as Accompaniment),
    member_ids: ((accompaniment_members as { user_id: string }[] | null) ?? []).map(m => m.user_id),
    reviews: ((appointments as { date: string }[] | null) ?? []).map(a => a.date),
  }))
}
export const setAccompanimentMembers = (id: string, ids: string[]) =>
  rpcFetch('set_accompaniment_members', { p_accompaniment: id, p_users: ids })

/** Crée le rendez-vous de bilan avec la même équipe. */
export const scheduleReview = (id: string, date: string) =>
  rpcFetch('schedule_accompaniment_review', { p_accompaniment: id, p_date: date })

export interface BranchHistoryEntry { id: string; user_id: string; user_name: string; started_at: string; ended_at: string }

/** Historique des sessions terminées d'un projet (100 dernières). */
export async function getBranchHistory(branchId: string): Promise<BranchHistoryEntry[]> {
  const rows = check(await supabase
    .from('time_entries')
    .select('id, user_id, started_at, ended_at, profiles(first_name, full_name, email)')
    .eq('branch_id', branchId)
    .not('ended_at', 'is', null)
    .order('started_at', { ascending: false })
    .limit(100)) as Row[]
  return rows.map(e => {
    const p = (Array.isArray(e.profiles) ? e.profiles[0] : e.profiles) as Row | null
    return {
      id: e.id as string, user_id: e.user_id as string,
      user_name: (p?.first_name as string) || (p?.full_name as string | undefined)?.split(' ')[0] || (p?.email as string) || 'Membre',
      started_at: e.started_at as string, ended_at: e.ended_at as string,
    }
  })
}

/** Coffre des identifiants : tout passe par le site, la base refuse l'accès direct. */
export const vaultCall = withUnlock((body) => sitePost('/api/vault', body))

async function sitePost<T>(path: string, body: Record<string, unknown>): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session) throw new Error('Non connecté')
  const { fetch: nativeFetch } = await import('@tauri-apps/plugin-http')
  const res = await nativeFetch(`${WEB_URL}${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({})) as { error?: string; locked?: boolean }
  if (!res.ok || data.error) throw Object.assign(new Error(data.error ?? `Erreur ${res.status}`), { locked: !!data.locked })
  return data as T
}

/** Écran de connexion : couleur du bouton pour cet e-mail ; null si incomplet ou hors ligne. */
export async function loginColor(email: string): Promise<string | null> {
  if (!email.includes('@')) return null
  try {
    const { fetch: nativeFetch } = await import('@tauri-apps/plugin-http')
    const res = await nativeFetch(`${WEB_URL}/api/login-color`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) })
    const { color } = await res.json() as { color: string | null }
    return color && /^#[0-9a-f]{6}$/i.test(color) ? color : null
  } catch { return null }
}

/** Chrono IA : crée (ou remplace) ma clé Claude Code, affichée une fois. */
export async function createAiKey(): Promise<string> {
  return await rpcFetch('create_ai_key', {}) as string
}

/** Chrono IA : relie une tâche à un site WordPress ; renvoie l'adresse normalisée. */
export async function setBranchAiSite(branchId: string, site: string): Promise<string | null> {
  return await rpcFetch('set_branch_ai_site', { p_branch_id: branchId, p_site: site }) as string | null
}

/** Chrono IA : état de mon connecteur Claude. */
export async function getAiStatus(): Promise<import('./ai-connector').AiStatus> {
  return await rpcFetch('my_ai_status', {}) as import('./ai-connector').AiStatus
}

/** Chrono IA : déconnecte mon connecteur (supprime ma clé). */
export async function revokeAiKey(): Promise<void> {
  await rpcFetch('revoke_ai_key', {})
}
