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
  const completedEntries = Array.from(
    recentEntries
      .filter((entry) => entry.ended_at !== null)
      .reduce((groups, entry) => {
        // Regrouper les sessions d'une même projet sur une même journée
        // (date française), tout en conservant chaque entrée en base.
        const day = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Europe/Paris',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).format(new Date(entry.started_at))
        const key = `${entry.branch_id}::${day}`
        const existing = groups.get(key)

        if (existing) {
          existing.duration_seconds += entry.duration_seconds ?? 0
          if (new Date(entry.started_at) > new Date(existing.started_at)) {
            existing.started_at = entry.started_at
          }
        } else {
          groups.set(key, {
            ...entry,
            id: key,
            duration_seconds: entry.duration_seconds ?? 0,
          })
        }

        return groups
      }, new Map<string, RecentTimeEntry & { duration_seconds: number }>())
      .values(),
  ).sort((a, b) => new Date(b.started_at).getTime() - new Date(a.started_at).getTime())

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
              {completedEntries.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {entry.branches.name}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      <Link
                        href={`/clients/${entry.branches.projects.slug}`}
                        className="hover:text-foreground hover:underline"
                      >
                        {entry.branches.projects.name}
                      </Link>
                      <span className="mx-2">·</span>
                      {new Intl.DateTimeFormat('fr-FR', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      }).format(new Date(entry.started_at))}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono text-sm font-semibold tabular-nums">
                    {formatSeconds(entry.duration_seconds ?? 0)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </section>


    </div>
  )
}
