import type { Metadata } from 'next'
import { createServerClient } from '@/lib/supabase/server'
import { getTasks, getAllClients, getTeam } from '@/lib/tasks-data'
import { TasksTable } from '@/components/tasks-table'
import type { TaskStatus } from '@/lib/tasks'

export const metadata: Metadata = { title: 'Tâches' }

type SP = { client?: string; moi?: string; etat?: string; terminees?: string }

export default async function TachesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const supabase = await createServerClient()
  const [{ data: { user } }, tasks, clients, team] = await Promise.all([
    supabase.auth.getUser(), getTasks(supabase), getAllClients(supabase), getTeam(supabase),
  ])
  const status = (['todo', 'in_progress', 'waiting', 'done'] as const).includes(sp.etat as TaskStatus) ? (sp.etat as TaskStatus) : null
  return (
    <TasksTable tasks={tasks} clients={clients} team={team} currentUserId={user?.id ?? null}
      filter={{ clientId: sp.client ?? null, mine: sp.moi === '1', status, showDone: sp.terminees === '1' }} />
  )
}
