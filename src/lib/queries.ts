import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import type { Project } from '@/types/database'

type SupabaseDb = SupabaseClient<Database>

/** Project row extended with the total number of members (derived from DB query). */
export type ProjectWithMemberCount = Project & { member_count: number }

/**
 * Returns all active projects where the current authenticated user is a member,
 * each annotated with its total member count.
 * Uses an INNER JOIN on project_members both to filter by membership and to
 * retrieve the aggregate count returned by PostgREST.
 */
export async function getProjects(supabase: SupabaseDb): Promise<ProjectWithMemberCount[]> {
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) return []

  const { data, error } = await supabase
    .from('projects')
    .select('id, name, status, created_by, created_at, project_members!inner(count)')
    .eq('project_members.user_id', user.id)
    .eq('status', 'active')

  if (error) throw new Error(error.message)

  // The query returns rows where project_members is an array of aggregate objects
  // like [{ count: 3 }]. We cast to Record to access the joined field, since the
  // Supabase TS type for custom selects cannot be inferred statically here.
  return (data ?? []).map((row) => {
    const r = row as Record<string, unknown>
    const membersAgg = r.project_members as Array<{ count: number }> | null
    const member_count = Number(membersAgg?.[0]?.count ?? 0)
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
