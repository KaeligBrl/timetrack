import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'

type SupabaseDb = SupabaseClient<Database>

export type CalendarEntry = {
  id: string
  branch_id: string
  user_id: string
  started_at: string
  ended_at: string | null
  duration_seconds: number | null
  branch_name: string
  project_id: string
  project_name: string
  project_slug: string
  user_name: string
  user_color: string | null
  note?: string | null
}

export async function getCalendarEntries(
  supabase: SupabaseDb,
  start: Date,
  end: Date,
  options: { projectId?: string; ownOnly?: boolean } = {},
): Promise<CalendarEntry[]> {
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError || !user) return []

  let query = supabase
    .from('time_entries')
    .select('id, branch_id, user_id, started_at, ended_at, duration_seconds, note, branches!inner(id, name, project_id, projects!inner(id, name, slug)), profiles(first_name, last_name, full_name, email, color)')
    .lt('started_at', end.toISOString())
    .or(`ended_at.is.null,ended_at.gt.${start.toISOString()}`)
    .order('started_at', { ascending: true })

  if (options.ownOnly) query = query.eq('user_id', user.id)
  if (options.projectId) query = query.eq('branches.project_id', options.projectId)

  const { data, error } = await query
  if (error) throw new Error(error.message)

  return (data ?? []).map((raw) => {
    const row = raw as unknown as {
      id: string; branch_id: string; user_id: string; started_at: string
      ended_at: string | null; duration_seconds: number | null; note: string | null
      branches: { id: string; name: string; project_id: string; projects: { id: string; name: string; slug: string } }
      profiles: { first_name: string | null; last_name: string | null; full_name: string | null; email: string | null; color: string | null } | null
    }
    return {
      id: row.id,
      branch_id: row.branch_id,
      user_id: row.user_id,
      started_at: row.started_at,
      ended_at: row.ended_at,
      duration_seconds: row.duration_seconds,
      branch_name: row.branches.name,
      project_id: row.branches.project_id,
      project_name: row.branches.projects.name,
      project_slug: row.branches.projects.slug,
      user_name: [row.profiles?.first_name].filter(Boolean).join(' ') || row.profiles?.full_name || row.profiles?.email || 'Membre',
      user_color: row.profiles?.color ?? null,
      note: row.note ?? null,
    }
  })
}
