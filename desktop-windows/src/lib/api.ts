import { supabase, rpcFetch } from './supabase'
import type {
  ActiveTimer, Branch, BranchAssignment, BranchEntry, CalendarEntry, HistoryRow,
  Member, Preferences, Project, ProjectTimeSummary,
} from './types'
import { displayName } from './types'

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
  const rows = check(await supabase.from('profiles').select('id, first_name, last_name, full_name, email, color').eq('id', uid).limit(1))
  return (rows as Member[])[0] ?? null
}

export async function updateProfile(firstName: string, lastName: string) {
  const uid = await getUserId()
  if (!uid) return
  const full = [firstName, lastName].filter(Boolean).join(' ')
  check(await supabase.from('profiles').update({ first_name: firstName, last_name: lastName, full_name: full }).eq('id', uid))
}

export async function updateProfileColor(color: string | null) {
  const uid = await getUserId()
  if (!uid) return
  check(await supabase.from('profiles').update({ color }).eq('id', uid))
}

export async function getAllUsers(): Promise<Member[]> {
  return check(await supabase.from('profiles').select('id, first_name, last_name, full_name, email, color').order('full_name')) as Member[]
}

export async function deleteUser(userId: string) {
  await rpcFetch('admin_delete_user', { p_user_id: userId })
}

// ── Préférences ───────────────────────────────────────────────────────────────

export const DEFAULT_PREFS: Preferences = { week_start: 'monday', week_end: 'friday', day_start: '08:30', day_end: '17:00', taux_horaire: null }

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
  })
}

// ── Projets ───────────────────────────────────────────────────────────────────

const PROJECT_COLS = 'id, name, slug, status, color, completed_at, budget_ht'

export async function getProjects(): Promise<Project[]> {
  return check(await supabase.from('projects').select(PROJECT_COLS).in('status', ['active', 'completed']).order('name')) as Project[]
}

export async function getAllProjects(): Promise<Project[]> {
  return check(await supabase.from('projects').select(PROJECT_COLS).order('name')) as Project[]
}

export async function getProjectTimeSummary(projectId: string): Promise<ProjectTimeSummary | null> {
  const data = await rpcFetch('get_project_time_summary', { p_project_id: projectId })
  return (Array.isArray(data) ? data[0] : data) ?? null
}

export async function createProject(name: string, slug: string, color: string | null, budgetHt: number | null, memberIds: string[] = []): Promise<string | null> {
  const uid = await getUserId()
  if (!uid) throw new Error('Non connecté')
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

// ── Tâches ────────────────────────────────────────────────────────────────────

export async function getBranchesWithStats(projectId: string): Promise<Branch[]> {
  const raw = check(await supabase
    .from('branches')
    .select('id, name, project_id, allocated_hours, color, budget_ht, status, completed_at, branch_assignments(user_id, profiles(first_name, last_name, full_name, color))')
    .eq('project_id', projectId)
    .order('name')) as Row[]
  const ids = raw.map(b => b.id as string)
  const secs: Record<string, number> = {}
  if (ids.length) {
    const entries = check(await supabase.from('time_entries').select('branch_id, duration_seconds').in('branch_id', ids).not('ended_at', 'is', null)) as { branch_id: string; duration_seconds: number | null }[]
    for (const e of entries) secs[e.branch_id] = (secs[e.branch_id] ?? 0) + (e.duration_seconds ?? 0)
  }
  return raw.map(b => ({
    id: b.id as string,
    name: b.name as string,
    project_id: b.project_id as string,
    allocated_hours: Number(b.allocated_hours ?? 0),
    color: (b.color as string | null) ?? null,
    budget_ht: b.budget_ht == null ? null : Number(b.budget_ht),
    status: (b.status as string) ?? 'active',
    completed_at: (b.completed_at as string | null) ?? null,
    logged_seconds: secs[b.id as string] ?? 0,
    branch_assignments: (b.branch_assignments as BranchAssignment[]) ?? [],
  }))
}

export async function getBranchesSimple(projectId: string): Promise<{ id: string; name: string; status: string }[]> {
  return check(await supabase.from('branches').select('id, name, status').eq('project_id', projectId).order('name')) as { id: string; name: string; status: string }[]
}

export async function createBranch(projectId: string, name: string, allocatedHours: number, color: string | null, budgetHt: number | null): Promise<string> {
  const body: Row = { project_id: projectId, name, allocated_hours: allocatedHours }
  if (color) body.color = color
  if (budgetHt != null) body.budget_ht = budgetHt
  const rows = check(await supabase.from('branches').insert(body).select('id')) as { id: string }[]
  if (!rows[0]) throw new Error('ID de tâche introuvable')
  return rows[0].id
}

export async function updateBranch(branchId: string, name: string, allocatedHours: number, color: string | null) {
  check(await supabase.from('branches').update({ name, allocated_hours: allocatedHours, color }).eq('id', branchId))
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
    .select('id, started_at, ended_at, duration_seconds, user_id, profiles(full_name, email)')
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
    }
  })
}

export async function getCalendarEntries(from: Date, to: Date, ownOnly: boolean, projectId?: string): Promise<CalendarEntry[]> {
  let q = supabase
    .from('time_entries')
    .select('id, branch_id, user_id, started_at, ended_at, duration_seconds, branches!inner(id, name, project_id, color, projects(id, name, slug)), profiles(first_name, last_name, full_name, email, color)')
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
    .select('id, branch_id, started_at, branches(name, projects(name))')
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
}

/** Toutes les sessions terminées d'un projet (sans limite), pour l'export PDF. */
export async function getProjectEntries(projectId: string): Promise<ProjectEntry[]> {
  const rows = check(await supabase
    .from('time_entries')
    .select('started_at, ended_at, duration_seconds, user_id, branches!inner(id, project_id), profiles(first_name, last_name, full_name, email)')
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
    }
  })
}
