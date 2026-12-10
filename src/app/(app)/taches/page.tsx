import type { Metadata } from 'next'
import { createServerClient } from '@/lib/supabase/server'
import { getTasks, getTeam, getTaskLists } from '@/lib/tasks-data'
import { TasksTable } from '@/components/tasks-table'
import { clientNames, type TaskStatus } from '@/lib/tasks'

export const metadata: Metadata = { title: 'Tâches' }

type SP = { client?: string; moi?: string; etat?: string; terminees?: string }

export default async function TachesPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams
  const supabase = await createServerClient()
  const [{ data: { user } }, tasks, team, lists] = await Promise.all([
    supabase.auth.getUser(), getTasks(supabase), getTeam(supabase), getTaskLists(supabase),
  ])
  const clients = [...new Set([...lists.clients.map((c) => c.name), ...clientNames(tasks)])].sort((a, b) => a.localeCompare(b, 'fr'))
  const status = lists.statuses.some((s) => s.key === sp.etat) ? (sp.etat as TaskStatus) : null
  return (
    <TasksTable tasks={tasks} clients={clients} statuses={lists.statuses} prios={lists.prios} team={team} currentUserId={user?.id ?? null}
      filter={{ client: sp.client ?? null, mine: sp.moi === '1', status, showDone: sp.terminees === '1' }} />
  )
}
