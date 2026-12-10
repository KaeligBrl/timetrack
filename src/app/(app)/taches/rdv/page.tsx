import type { Metadata } from 'next'
import { createServerClient } from '@/lib/supabase/server'
import { getAppointments, getTaskLists, getTeam } from '@/lib/tasks-data'
import { AppointmentsTable } from '@/components/appointments-table'

export const metadata: Metadata = { title: 'Rendez-vous' }

export default async function RdvPage() {
  const supabase = await createServerClient()
  const [{ data: { user } }, items, team, lists] = await Promise.all([
    supabase.auth.getUser(), getAppointments(supabase), getTeam(supabase), getTaskLists(supabase),
  ])
  return <AppointmentsTable items={items} team={team} clients={lists.clients.map((c) => c.name)} currentUserId={user?.id ?? null} />
}
