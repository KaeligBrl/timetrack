import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import type { Project, Branch, BranchWithAssignments, TimeEntry } from '@/types/database'
import type { HistorySession } from './budget'

export type { HistorySession }

type SupabaseDb = SupabaseClient<Database>

/** Project row extended with the total number of members (derived from DB query). */
export type ProjectWithMemberCount = Project & { member_count: number }

/**
 * Returns all active projects where the current authenticated user is a member,
 * each annotated with the total member count across all members (not just the
 * current user).
 *
 * Two separate joins on project_members are used:
 *   - `member_filter` (INNER, filtered by user_id): restricts results to
 *     projects the current user belongs to.
 *   - `all_members` (outer, unfiltered): counts every member of those projects.
 *
 * Without the split, the `.eq` filter would be pushed into the aggregate join
 * and the count would always be 1 (only the current user's row).
 */
export async function getProjects(supabase: SupabaseDb): Promise<ProjectWithMemberCount[]> {
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) return []

  const { data, error } = await supabase
    .from('projects')
    .select('id, name, slug, status, created_by, created_at, color, completed_at, budget_ht, no_budget, member_filter:project_members!inner(user_id), all_members:project_members(count)')
    .eq('member_filter.user_id', user.id)
    .in('status', ['active', 'completed'])

  if (error) throw new Error(error.message)

  // Cast each row to Record so we can access the two aliased join fields whose
  // types Supabase TS cannot infer statically from a custom select string.
  return (data ?? []).map((row) => {
    const r = row as Record<string, unknown>
    const allMembers = r.all_members as Array<{ count: number }> | null
    const member_count = Number(allMembers?.[0]?.count ?? 0)
    return {
      id: r.id as string,
      name: r.name as string,
      slug: r.slug as string,
      status: r.status as 'active' | 'archived' | 'completed',
      created_by: r.created_by as string,
      created_at: r.created_at as string,
      color: (r.color as string | null) ?? null,
      completed_at: (r.completed_at as string | null) ?? null,
      budget_ht: (r.budget_ht as number | null) ?? null,
      no_budget: !!r.no_budget,
      member_count,
    }
  })
}

/**
 * Creates a new project and adds the current user plus an optional initial
 * member in one database transaction. Returns the newly created project row.
 */
export async function createProject(
  supabase: SupabaseDb,
  name: string,
  member_id: string | null = null,
  color?: string | null,
  budget_ht?: number | null,
): Promise<Project> {
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) throw new Error('Not authenticated')

  // Homonyme caché (archivé ou sans toi) : on le reprend au lieu de bloquer.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: claimed, error: claimError } = await (supabase.rpc as any)('claim_homonym_client', {
    p_name: name, p_member_ids: member_id ? [member_id] : [],
  })
  if (claimError) throw new Error(claimError.message)
  if (claimed) {
    const { data: p } = await supabase.from('projects').select('*').eq('id', claimed as string).single()
    return p as Project
  }

  const { data: project, error } = await supabase.rpc('create_project_with_member', {
    p_name: name,
    p_member_id: member_id,
    p_budget_ht: budget_ht ?? null,
  })

  if (error || !project) {
    throw new Error(error?.message ?? 'Impossible de créer le client.')
  }

  const projectId = (project as Project).id

  // Always ensure the creator is a member (the RPC only adds p_member_id)
  await supabase
    .from('project_members')
    .upsert({ project_id: projectId, user_id: user.id }, { onConflict: 'project_id,user_id', ignoreDuplicates: true })

  if (color) {
    await supabase.from('projects').update({ color }).eq('id', projectId)
  }

  return project as Project
}

/**
 * Adds a user (by UUID) as a member of an existing project.
 * Per Ruling C4: takes user_id directly — no email lookup needed.
 */
export async function addProjectMember(
  supabase: SupabaseDb,
  project_id: string,
  user_id: string,
): Promise<void> {
  const { error } = await supabase
    .from('project_members')
    .insert({ project_id, user_id })

  if (error) throw new Error(error.message)
}


/**
 * Removes a user from a project. Database RLS restricts this to project creators.
 */
export async function removeProjectMember(
  supabase: SupabaseDb,
  project_id: string,
  user_id: string,
): Promise<void> {
  // Remove branch assignments first so a removed member is no longer
  // assigned to any branch of this project.
  const { data: branches, error: branchesError } = await supabase
    .from('branches')
    .select('id')
    .eq('project_id', project_id)

  if (branchesError) throw new Error(branchesError.message)

  const branchIds = (branches ?? []).map((branch) => branch.id)
  if (branchIds.length > 0) {
    const { error: assignmentsError } = await supabase
      .from('branch_assignments')
      .delete()
      .in('branch_id', branchIds)
      .eq('user_id', user_id)

    if (assignmentsError) throw new Error(assignmentsError.message)
  }

  const { error } = await supabase
    .from('project_members')
    .delete()
    .eq('project_id', project_id)
    .eq('user_id', user_id)

  if (error) throw new Error(error.message)
}

/**
 * Returns all branches for a given project, with their assignments and
 * the assigned profiles (name) joined in.
 */
export async function getBranches(supabase: SupabaseDb, project_id: string): Promise<BranchWithAssignments[]> {
  const { data, error } = await supabase
    .from('branches')
    .select('*, branch_assignments(user_id, profiles(first_name, last_name, full_name))')
    .eq('project_id', project_id)

  if (error) throw new Error(error.message)
  // Supabase cannot statically resolve the branch_assignments join without a
  // foreign key Relationship entry in the Database type map; cast via unknown.
  return (data ?? []) as unknown as BranchWithAssignments[]
}

/**
 * Returns the branches of a project that the given user is assigned to.
 * Queries branch_assignments with an inner join on branches, filtered by
 * both user_id and project_id.
 */
export async function getUserBranchesForProject(
  supabase: SupabaseDb,
  project_id: string,
  user_id: string,
): Promise<Branch[]> {
  const { data, error } = await supabase
    .from('branch_assignments')
    .select('branches!inner(*)')
    .eq('user_id', user_id)
    .eq('branches.project_id', project_id)

  if (error) throw new Error(error.message)

  // The join returns rows like { branches: BranchRow }; extract the branch objects.
  return (data ?? []).map((row) => {
    const r = row as Record<string, unknown>
    return r.branches as Branch
  })
}

/**
 * Creates a new branch in the given project with an allocated hour budget.
 */
export async function createBranch(
  supabase: SupabaseDb,
  project_id: string,
  name: string,
  allocated_hours: number,
  color?: string | null,
  budget_ht?: number | null,
  allocation_period: 'total' | 'monthly' = 'total',
): Promise<Branch> {
  const { data, error } = await supabase
    .from('branches')
    .insert({ project_id, name, allocated_hours, allocation_period, color: color ?? null, budget_ht: budget_ht ?? null })
    .select()
    .single()

  if (error || !data) throw new Error(error?.message ?? 'Failed to create branch')
  return data as Branch
}

/** Branch row extended with computed budget data for the project dashboard. */
export type BranchWithStats = Branch & {
  branch_assignments: Array<{ user_id: string; profiles: { first_name: string | null; last_name: string | null; full_name: string | null } | null }>
  /** Total seconds logged (completed entries + elapsed from all active entries). */
  logged_seconds: number
  /** Seconds logged since the 1st of the current month. */
  month_logged_seconds: number
  /** Part du temps enregistrée par le chrono IA (hooks Claude Code). */
  ai_seconds: number
  /** Active (open-ended) timer entries for this branch (usually 0 or 1). */
  active_entries: TimeEntry[]
}

/** Project row extended with branches + budget stats. */
export type ProjectWithStats = Project & {
  branches: BranchWithStats[]
}

/**
 * Returns a project with all its branches, each enriched with:
 * - `logged_seconds`: sum of completed `duration_seconds` + elapsed from any active entry
 * - `active_entry`: the open TimeEntry (ended_at IS NULL) for the branch, or null
 * - `branch_assignments`: assignees with their profile names
 *
 * Returns null if the project does not exist.
 */
export async function getProjectWithStats(
  supabase: SupabaseDb,
  project_slug: string,
): Promise<ProjectWithStats | null> {
  // 1. Load the project row
  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select('id, name, slug, status, created_by, created_at, color, completed_at, budget_ht, no_budget')
    .eq('slug', project_slug)
    .single()

  if (projectError || !project) return null

  // 2. Load branches with assignments + profile names
  const branches = await getBranches(supabase, project.id)

  if (branches.length === 0) {
    return { ...(project as Project), branches: [] }
  }

  const branchIds = branches.map((b) => b.id)

  // 3. Completed time entries — only rows with duration_seconds set
  const { data: completedRows } = await supabase
    .from('time_entries')
    .select('branch_id, started_at, duration_seconds')
    .in('branch_id', branchIds)
    .not('ended_at', 'is', null)

  // 3b. Temps IA (table à part : hors budget)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: aiRows } = await (supabase as any).from('ai_entries').select('branch_id, duration_seconds').in('branch_id', branchIds)

  // 4. Active (open) time entries — ended_at IS NULL
  const { data: activeRows } = await supabase
    .from('time_entries')
    .select('*')
    .in('branch_id', branchIds)
    .is('ended_at', null)

  // Build per-branch accumulated completed seconds
  const completedSecsMap = new Map<string, number>()
  const monthSecsMap = new Map<string, number>()
  const aiSecsMap = new Map<string, number>()
  for (const r of (aiRows ?? []) as { branch_id: string; duration_seconds: number }[]) aiSecsMap.set(r.branch_id, (aiSecsMap.get(r.branch_id) ?? 0) + r.duration_seconds)
  const nowD = new Date()
  const monthStart = new Date(nowD.getFullYear(), nowD.getMonth(), 1).getTime()
  for (const row of completedRows ?? []) {
    const existing = completedSecsMap.get(row.branch_id) ?? 0
    completedSecsMap.set(row.branch_id, existing + (row.duration_seconds ?? 0))
    if (new Date(row.started_at).getTime() >= monthStart) monthSecsMap.set(row.branch_id, (monthSecsMap.get(row.branch_id) ?? 0) + (row.duration_seconds ?? 0))
  }

  // Build per-branch active entries (collect all, in case of concurrent timers)
  const activeEntryMap = new Map<string, TimeEntry[]>()
  for (const row of (activeRows ?? []) as TimeEntry[]) {
    const existing = activeEntryMap.get(row.branch_id) ?? []
    activeEntryMap.set(row.branch_id, [...existing, row])
  }

  const now = Date.now()

  const branchesWithStats: BranchWithStats[] = branches.map((branch) => {
    const completedSecs = completedSecsMap.get(branch.id) ?? 0
    const activeEntries = activeEntryMap.get(branch.id) ?? []
    const activeSecs = activeEntries.reduce(
      (sum, entry) => sum + Math.floor((now - new Date(entry.started_at).getTime()) / 1000),
      0,
    )
    return {
      ...branch,
      logged_seconds: completedSecs + activeSecs,
      month_logged_seconds: (monthSecsMap.get(branch.id) ?? 0) + activeSecs,
      ai_seconds: aiSecsMap.get(branch.id) ?? 0,
      active_entries: activeEntries,
    }
  })

  return { ...(project as Project), branches: branchesWithStats }
}

/**
 * Assigns a user to a branch by inserting a branch_assignment row.
 */
export async function assignUserToBranch(
  supabase: SupabaseDb,
  branch_id: string,
  user_id: string,
): Promise<void> {
  const { error } = await supabase
    .from('branch_assignments')
    .insert({ branch_id, user_id })

  if (error) throw new Error(error.message)
}

/**
 * Returns the last 100 completed time entries for a project, grouped by
 * branch, user and calendar day (Europe/Paris). All entries for the same
 * task and member on a given day are combined into one history row.
 * Individual entries remain available in the expandable detail.
 */
export async function getHistory(
  supabase: SupabaseDb,
  project_id: string,
): Promise<HistorySession[]> {
  const { data, error } = await supabase
    .from('time_entries')
    .select('*, branches!inner(id, name, project_id), profiles(id, full_name, email)')
    .eq('branches.project_id', project_id)
    .not('ended_at', 'is', null)
    .order('started_at', { ascending: false })
    .limit(100)

  if (error) throw new Error(error.message)

  type RawRow = TimeEntry & {
    branches: { id: string; name: string; project_id: string }
    profiles: { id: string; full_name: string | null; email: string | null } | null
  }
  const rows = (data ?? []) as unknown as RawRow[]
  const groups = new Map<string, HistorySession>()

  for (const row of rows) {
    const day = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Paris',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(row.started_at))
    const key = `${row.branch_id}::${row.user_id}::${day}`

    // Strip join aliases so the entry conforms to TimeEntry.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { branches: _b, profiles: _p, ...entry } = row as RawRow & Record<string, unknown>
    const timeEntry = entry as TimeEntry
    const existing = groups.get(key)

    if (existing) {
      existing.total_seconds += row.duration_seconds ?? 0
      existing.entries.push(timeEntry)
      if (new Date(row.started_at) < new Date(existing.started_at)) {
        existing.started_at = row.started_at
      }
      if (new Date(row.ended_at!) > new Date(existing.ended_at)) {
        existing.ended_at = row.ended_at!
      }
    } else {
      groups.set(key, {
        branch: { id: row.branches.id, name: row.branches.name },
        user: {
          id: row.user_id,
          // Prénom seul à l'affichage
          full_name: row.profiles?.full_name?.split(' ')[0] ?? null,
          email: row.profiles?.email ?? null,
        },
        started_at: row.started_at,
        ended_at: row.ended_at!,
        total_seconds: row.duration_seconds ?? 0,
        entries: [timeEntry],
      })
    }
  }

  return Array.from(groups.values()).sort(
    (a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime(),
  )
}

/** A recent time entry enriched with its branch and project labels. */
export type RecentTimeEntry = TimeEntry & {
  branches: {
    id: string
    name: string
    projects: { id: string; name: string; slug: string }
  }
}

/**
 * Returns the authenticated user's latest time entries, including the
 * branch and project names used by the time-tracking dashboard.
 */
export async function getRecentTimeEntries(
  supabase: SupabaseDb,
  limit = 8,
): Promise<RecentTimeEntry[]> {
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) return []

  const { data, error } = await supabase
    .from('time_entries')
    .select('*, branches!inner(id, name, projects!inner(id, name, slug))')
    .eq('user_id', user.id)
    .order('started_at', { ascending: false })
    .limit(limit)

  if (error) throw new Error(error.message)
  return (data ?? []) as unknown as RecentTimeEntry[]
}

/** Per-project total logged seconds for the authenticated user. */
export type ProjectTimeTotal = {
  project_id: string
  project_name: string
  total_seconds: number
}

export async function getProjectTimeTotals(supabase: SupabaseDb): Promise<ProjectTimeTotal[]> {
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) return []

  const { data, error } = await supabase
    .from('time_entries')
    .select('duration_seconds, branches!inner(project_id, projects!inner(id, name))')
    .eq('user_id', user.id)
    .not('ended_at', 'is', null)

  if (error) return []

  const totals = new Map<string, ProjectTimeTotal>()
  for (const row of (data ?? []) as unknown as Array<{ duration_seconds: number | null; branches: { project_id: string; projects: { id: string; name: string } } }>) {
    const pid = row.branches.project_id
    const existing = totals.get(pid)
    if (existing) {
      existing.total_seconds += row.duration_seconds ?? 0
    } else {
      totals.set(pid, { project_id: pid, project_name: row.branches.projects.name, total_seconds: row.duration_seconds ?? 0 })
    }
  }

  return Array.from(totals.values()).sort((a, b) => b.total_seconds - a.total_seconds)
}

export async function getBranchById(
  supabase: SupabaseDb,
  branch_id: string,
): Promise<(BranchWithStats & { project: Project }) | null> {
  const { data, error } = await supabase
    .from('branches')
    .select('*, branch_assignments(user_id, profiles(first_name, last_name, full_name)), projects(id, name, slug, status, created_by, created_at)')
    .eq('id', branch_id)
    .single()
  if (error || !data) return null
  const raw = data as unknown as Record<string, unknown>
  const { projects: project, ...branch } = raw
  return { ...(branch as BranchWithStats), logged_seconds: 0, month_logged_seconds: 0, ai_seconds: 0, active_entries: [], project: project as Project }
}

export async function updateBranch(
  supabase: SupabaseDb,
  branch_id: string,
  name: string,
  allocated_hours: number,
  color?: string | null,
  allocation_period: 'total' | 'monthly' = 'total',
): Promise<void> {
  const { error } = await supabase
    .from('branches')
    .update({ name, allocated_hours, allocation_period, color: color ?? null })
    .eq('id', branch_id)
  if (error) throw new Error(error.message)
}

export async function deleteBranch(
  supabase: SupabaseDb,
  branch_id: string,
): Promise<void> {
  const { error } = await supabase
    .from('branches')
    .delete()
    .eq('id', branch_id)
  if (error) throw new Error(error.message)
}
