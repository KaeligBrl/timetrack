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
