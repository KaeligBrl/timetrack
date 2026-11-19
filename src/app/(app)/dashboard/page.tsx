import type { Metadata } from 'next'
import Link from 'next/link'
import { createServerClient } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Dashboard' }
import {
  getProjects,
  getRecentTimeEntries,
  getProjectTimeTotals,
  type ProjectWithMemberCount,
  type RecentTimeEntry,
  type ProjectTimeTotal,
} from '@/lib/queries'
import { getRegisteredProjectMembers, type ProjectMemberOption } from '@/lib/project-members'
import { getCalendarEntries } from '@/lib/calendar'
import { ActivityCalendar } from '@/components/activity-calendar'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CreateProjectDialog } from '@/components/create-project-dialog'
import { FirstProjectDialog } from '@/components/first-project-dialog'
import { ProjectTimeChart } from '@/components/project-time-chart'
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
  let projectTimeTotals: ProjectTimeTotal[] = []

  const rangeStart = new Date()
  rangeStart.setDate(rangeStart.getDate() - 90)
  rangeStart.setHours(0, 0, 0, 0)
  const rangeEnd = new Date()
  rangeEnd.setDate(rangeEnd.getDate() + 90)
  rangeEnd.setHours(23, 59, 59, 999)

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

  try {
    projectTimeTotals = await getProjectTimeTotals(supabase)
  } catch (err) {
    console.error('[DashboardPage] Failed to load project time totals:', err)
  }

  const activeEntry = recentEntries.find((entry) => entry.ended_at === null) ?? null
  const completedEntries = Array.from(
    recentEntries
      .filter((entry) => entry.ended_at !== null)
      .reduce((groups, entry) => {
        // Regrouper les sessions d'une même tâche sur une même journée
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
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Mes projets</h2>
            <p className="text-sm text-muted-foreground">
              Accédez rapidement à vos projets actifs.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground">
              {projects.length} {projects.length === 1 ? 'projet' : 'projets'}
            </span>
            <CreateProjectDialog availableUsers={availableUsers} />
          </div>
        </div>

        {projects.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center space-y-3">
              <p className="text-sm font-medium">Vous n&apos;avez pas encore de projet.</p>
              <p className="text-sm text-muted-foreground">
                Créez votre premier projet pour commencer à suivre votre temps.
              </p>
              <div className="flex justify-center pt-1">
                <CreateProjectDialog availableUsers={availableUsers} />
              </div>
            </CardContent>
          </Card>
        ) : (
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </section>
        )}
      </section>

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

      <ActivityCalendar entries={calendarEntries} currentUserId={user?.id ?? ''} />

      {projectTimeTotals.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold">Temps par projet</h2>
            <p className="text-sm text-muted-foreground">Total des heures enregistrées sur chaque projet.</p>
          </div>
          <Card>
            <CardContent className="pt-4">
              <ProjectTimeChart data={projectTimeTotals} />
            </CardContent>
          </Card>
        </section>
      )}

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
                        href={`/projects/${entry.branches.projects.slug}`}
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

function ProjectCard({ project }: { project: ProjectWithMemberCount }) {
  return (
    <Link href={`/projects/${project.slug}`} className="block">
      <Card className="h-full cursor-pointer transition-shadow hover:shadow-md">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            {project.color && (
              <span className="inline-block w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: project.color }} />
            )}
            {project.name}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
              project.status === 'active'
                ? 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400'
                : 'bg-muted text-muted-foreground'
            }`}
          >
            {project.status === 'active' ? 'Actif' : 'Archivé'}
          </span>
          <span className="text-xs text-muted-foreground">
            {project.member_count} {project.member_count === 1 ? 'membre' : 'membres'}
          </span>
        </CardContent>
      </Card>
    </Link>
  )
}
