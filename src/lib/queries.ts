import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import type { Project, Branch, BranchWithAssignments } from '@/types/database'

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
    .select('id, name, status, created_by, created_at, member_filter:project_members!inner(user_id), all_members:project_members(count)')
    .eq('member_filter.user_id', user.id)
    .eq('status', 'active')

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
      status: r.status as 'active' | 'archived',
      created_by: r.created_by as string,
      created_at: r.created_at as string,
      member_count,
    }
  })
}

/**
 * Creates a new project and adds the current user as its first member.
 * Returns the newly created project row.
 */
export async function createProject(supabase: SupabaseDb, name: string): Promise<Project> {
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) throw new Error('Not authenticated')

  const { data: project, error: insertError } = await supabase
    .from('projects')
    .insert({ name, status: 'active', created_by: user.id })
    .select()
    .single()

  if (insertError || !project) throw new Error(insertError?.message ?? 'Failed to create project')

  const { error: memberError } = await supabase
    .from('project_members')
    .insert({ project_id: project.id, user_id: user.id })

  if (memberError) throw new Error(memberError.message)

  return project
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
 * Returns all branches for a given project, with their assignments and
 * the assigned profiles (name) joined in.
 */
export async function getBranches(supabase: SupabaseDb, project_id: string): Promise<BranchWithAssignments[]> {
  const { data, error } = await supabase
    .from('branches')
    .select('*, branch_assignments(user_id, profiles(full_name))')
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
): Promise<Branch> {
  const { data, error } = await supabase
    .from('branches')
    .insert({ project_id, name, allocated_hours })
    .select()
    .single()

  if (error || !data) throw new Error(error?.message ?? 'Failed to create branch')
  return data as Branch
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
