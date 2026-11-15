import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import type { Project } from '@/types/database'

type SupabaseDb = SupabaseClient<Database>

/**
 * Returns all active projects where the current authenticated user is a member.
 * Uses an INNER JOIN on project_members to filter by membership.
 */
export async function getProjects(supabase: SupabaseDb): Promise<Project[]> {
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) return []

  const { data, error } = await supabase
    .from('projects')
    .select('*, project_members!inner(user_id)')
    .eq('project_members.user_id', user.id)
    .eq('status', 'active')

  if (error) throw new Error(error.message)

  // Strip the joined project_members field — only return Project columns.
  // We cast each row to Record<string, unknown> before spreading because the
  // Supabase join type includes the nested relation and TS cannot statically
  // narrow the spread to just the Project keys.
  return (data ?? []).map((row) => {
    const { project_members: _pm, ...project } = row as Record<string, unknown>
    void _pm
    return project as unknown as Project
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
