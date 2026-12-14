import type { Metadata } from 'next'
import { createServerClient } from '@/lib/supabase/server'
import { getAppointments, getPlaces, getTaskLists, getTasks } from '@/lib/tasks-data'
import { TaskListsEditor } from '@/components/task-lists-editor'

export const metadata: Metadata = { title: 'Réglages To Do' }

export default async function ListesPage() {
  const supabase = await createServerClient()
  const [lists, tasks, places, appointments] = await Promise.all([getTaskLists(supabase), getTasks(supabase), getPlaces(supabase), getAppointments(supabase)])
  return <TaskListsEditor lists={lists} tasks={tasks} places={places} appointments={appointments} />
}
