import type { Metadata } from 'next'
import { createServerClient } from '@/lib/supabase/server'
import { getTaskLists, getTasks } from '@/lib/tasks-data'
import { TaskListsEditor } from '@/components/task-lists-editor'

export const metadata: Metadata = { title: 'Listes des tâches' }

export default async function ListesPage() {
  const supabase = await createServerClient()
  const [lists, tasks] = await Promise.all([getTaskLists(supabase), getTasks(supabase)])
  return <TaskListsEditor lists={lists} tasks={tasks} />
}
