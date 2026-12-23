import { DueList } from '@/components/due-list'
import type { Metadata } from 'next'
import Link from 'next/link'
import { createServerClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Dashboard' }
import {
  getProjects,
  getRecentTimeEntries,
  type ProjectWithMemberCount,
  type RecentTimeEntry,
} from '@/lib/queries'
import { getRegisteredProjectMembers, type ProjectMemberOption } from '@/lib/project-members'
import { getCalendarEntries } from '@/lib/calendar'
import { autoStopOverdueTimer } from '@/lib/timer'
import { ActivityCalendar } from '@/components/activity-calendar'
import { Card, CardContent } from '@/components/ui/card'
import { FirstProjectDialog } from '@/components/first-project-dialog'
import { DashboardTimer } from '@/components/dashboard-timer'
import { ManualTimeEntryForm } from '@/components/manual-time-entry-form'
import { formatSeconds } from '@/lib/utils'
import { entrySeconds, groupEntriesByDayNote } from '@/lib/entry-groups'

/**
 * Time-tracking dashboard.
 * Shows the active timer, the user's personal calendar and active projects.
 */
export default async function DashboardPage() {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()

  let projects: ProjectWithMemberCount[] = []
  let availableUsers: ProjectMemberOption[] = []
  let recentEntries: RecentTimeEntry[] = []

  const rangeStart = new Date()
  rangeStart.setDate(rangeStart.getDate() - 90)
  rangeStart.setHours(0, 0, 0, 0)
  const rangeEnd = new Date()
  rangeEnd.setDate(rangeEnd.getDate() + 90)
  rangeEnd.setHours(23, 59, 59, 999)

  // Auto-stop si le timer actif a dépassé l'heure de fin de journée configurée
  await autoStopOverdueTimer(supabase)

  const calendarEntries = await getCalendarEntries(supabase, rangeStart, rangeEnd, { ownOnly: true })

  try {
    projects = await getProjects(supabase)
  } catch (err) {
    console.error('[DashboardPage] Failed to load projects:', err)
  }

  try {
    availableUsers = await getRegisteredProjectMembers(supabase)
  } catch (err) {
    console.error('[DashboardPage] Failed to load registered users:', err)
  }

  try {
    recentEntries = await getRecentTimeEntries(supabase, 100)
  } catch (err) {
    console.error('[DashboardPage] Failed to load recent time entries:', err)
  }

  const activeEntry = recentEntries.find((entry) => entry.ended_at === null) ?? null
  // Sessions d'un même projet, un même jour, avec le même « Sur quoi tu travailles ? » : cumulées
  type Recent = RecentTimeEntry & { note?: string | null }
  const completedEntries = groupEntriesByDayNote((recentEntries as Recent[]).filter((entry) => entry.ended_at !== null))
  const hm = (iso: string) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {projects.length === 0 && (
        <FirstProjectDialog availableUsers={availableUsers} />
      )}
      {projects.length > 0 && (
        <>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Suivi du temps</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Retrouvez vos heures et gérez votre activité.
            </p>
          </div>

          <DashboardTimer
            projects={projects}
            initialEntry={activeEntry}
            projectName={activeEntry?.branches.projects.name ?? null}
            branchName={activeEntry?.branches.name ?? null}
            userId={user?.id ?? ''}
            noBudget={!!projects.find((p) => p.id === activeEntry?.branches.projects.id)?.no_budget}
          />

          <div className="flex justify-end">
            <ManualTimeEntryForm projects={projects} />
          </div>
        </>
      )}

      <DueList />

      <ActivityCalendar entries={calendarEntries} currentUserId={user?.id ?? ''} />

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Activité récente</h2>
            <p className="text-sm text-muted-foreground">
              Vos dernières sessions de travail.
            </p>
          </div>
          <span className="text-xs text-muted-foreground">
            {completedEntries.length} {completedEntries.length === 1 ? 'session' : 'sessions'}
          </span>
        </div>

        <Card>
          {completedEntries.length === 0 ? (
            <CardContent className="py-10 text-center">
              <p className="text-sm font-medium">Aucune activité pour le moment</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Démarrez un chronomètre pour enregistrer votre première session.
              </p>
            </CardContent>
          ) : (
            <div className="divide-y">
              {completedEntries.map((group) => {
                const entry = group.entries[group.entries.length - 1]
                return (
                <div key={group.key} className="px-5 py-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {entry.branches.name}
                        {group.note && <span className="font-normal text-muted-foreground"> — {group.note}</span>}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        <Link href={`/clients/${entry.branches.projects.slug}`} className="hover:text-foreground hover:underline">
                          {entry.branches.projects.name}
                        </Link>
                        <span className="mx-2">·</span>
                        {new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(group.latest_started_at))}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-sm font-semibold tabular-nums">
                      {formatSeconds(group.total_seconds)}
                    </span>
                  </div>
                  {group.entries.length > 1 && (
                    <details className="mt-2 text-xs text-muted-foreground">
                      <summary className="cursor-pointer select-none hover:text-foreground">{group.entries.length} timers</summary>
                      <ul className="mt-1 space-y-0.5 pl-4">
                        {group.entries.map((s) => (
                          <li key={s.id} className="flex justify-between gap-3 font-mono tabular-nums">
                            <span>{hm(s.started_at)} – {s.ended_at ? hm(s.ended_at) : '…'}</span>
                            <span>{formatSeconds(entrySeconds(s))}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
                )
              })}
            </div>
          )}
        </Card>
      </section>


    </div>
  )
}
