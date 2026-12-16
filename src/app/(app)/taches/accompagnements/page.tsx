import type { Metadata } from 'next'
import { createServerClient } from '@/lib/supabase/server'
import { getAccompaniments, getTaskLists, getTeam } from '@/lib/tasks-data'
import { AccompanimentsCards } from '@/components/accompaniments-cards'

export const metadata: Metadata = { title: 'Accompagnements' }

export default async function AccompagnementsPage() {
  const supabase = await createServerClient()
  const [{ data: { user } }, items, team, lists] = await Promise.all([
    supabase.auth.getUser(), getAccompaniments(supabase), getTeam(supabase), getTaskLists(supabase),
  ])
  return <AccompanimentsCards items={items} team={team} clients={lists.clients.map((c) => c.name)} currentUserId={user?.id ?? null} />
}
