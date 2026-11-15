import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'

type SupabaseDb = SupabaseClient<Database>

export type ProjectMemberOption = {
  id: string
  first_name: string | null
  last_name: string | null
  full_name: string | null
  email: string | null
}

export async function getProjectMembers(
  supabase: SupabaseDb,
  project_id: string,
): Promise<ProjectMemberOption[]> {
  const { data: memberships, error: membershipError } = await supabase
    .from('project_members')
    .select('user_id')
    .eq('project_id', project_id)

  if (membershipError) throw new Error(membershipError.message)
  const userIds = (memberships ?? []).map((membership) => membership.user_id)
  if (userIds.length === 0) return []

  const { data: profiles, error: profilesError } = await supabase
    .from('profiles')
    .select('id, first_name, last_name, full_name, email')
    .in('id', userIds)
    .order('last_name', { ascending: true })

  if (profilesError) throw new Error(profilesError.message)
  return (profiles ?? []).map((profile) => ({
    id: profile.id,
    first_name: profile.first_name,
    last_name: profile.last_name,
    full_name: profile.full_name,
    email: profile.email,
  }))
}

/**
 * Returns profiles that are not yet members of the project.
 * The creator-only profiles SELECT policy added in migration 007 allows
 * project owners to choose from registered users without exposing UUIDs.
 */
export async function getAvailableProjectMembers(
  supabase: SupabaseDb,
  project_id: string,
): Promise<ProjectMemberOption[]> {
  const { data: memberships, error: membershipError } = await supabase
    .from('project_members')
    .select('user_id')
    .eq('project_id', project_id)

  if (membershipError) throw new Error(membershipError.message)
  const memberIds = new Set((memberships ?? []).map((membership) => membership.user_id))

  const { data: profiles, error: profilesError } = await supabase
    .from('profiles')
    .select('id, first_name, last_name, full_name, email')
    .order('last_name', { ascending: true })

  if (profilesError) throw new Error(profilesError.message)

  return (profiles ?? [])
    .filter((profile) => !memberIds.has(profile.id))
    .map((profile) => ({
      id: profile.id,
      first_name: profile.first_name,
      last_name: profile.last_name,
      full_name: profile.full_name,
      email: profile.email,
    }))
}

/**
 * Returns registered users available to add during project creation.
 * The authenticated-profile visibility policy in migration 008 protects this
 * directory from anonymous access.
 */
export async function getRegisteredProjectMembers(
  supabase: SupabaseDb,
): Promise<ProjectMemberOption[]> {
  const { data: { user }, error: userError } = await supabase.auth.getUser()
  if (userError || !user) return []

  const { data: profiles, error } = await supabase
    .from('profiles')
    .select('id, first_name, last_name, full_name, email')
    .neq('id', user.id)
    .order('last_name', { ascending: true })
    .order('first_name', { ascending: true })

  if (error) throw new Error(error.message)

  return (profiles ?? []).map((profile) => ({
    id: profile.id,
    first_name: profile.first_name,
    last_name: profile.last_name,
    full_name: profile.full_name,
    email: profile.email,
  }))
}
