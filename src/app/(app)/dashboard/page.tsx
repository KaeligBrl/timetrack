import Link from 'next/link'
import { createServerClient } from '@/lib/supabase/server'
import {
  getProjects,
  getRecentTimeEntries,
  type ProjectWithMemberCount,
  type RecentTimeEntry,
} from '@/lib/queries'
import { getRegisteredProjectMembers, type ProjectMemberOption } from '@/lib/project-members'
import { getCalendarEntries } from '@/lib/calendar'
import { ActivityCalendar } from '@/components/activity-calendar'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CreateProjectDialog } from '@/components/create-project-dialog'
import { DashboardTimer } from '@/components/dashboard-timer'
import { ManualTimeEntryForm } from '@/components/manual-time-entry-form'
import { formatSeconds } from '@/lib/utils'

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

  // KPI calculations
  const todayStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date())
  const todaySeconds = completedEntries
    .filter(e => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(e.started_at)) === todayStr)
    .reduce((s, e) => s + (e.duration_seconds ?? 0), 0)

  const now = new Date()
  const dow = now.getDay()
  const weekStart = new Date(now)
  weekStart.setDate(now.getDate() - (dow === 0 ? 6 : dow - 1))
  weekStart.setHours(0, 0, 0, 0)
  const weekSeconds = completedEntries
    .filter(e => new Date(e.started_at) >= weekStart)
    .reduce((s, e) => s + (e.duration_seconds ?? 0), 0)

  const activeProjects = projects.filter(p => p.status === 'active').length

  return (
    <div className="mx-auto max-w-6xl space-y-8">

      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="mt-1 text-sm text-muted-foreground">Vue d&apos;ensemble de votre activité.</p>
      </div>

      {/* KPI cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          label="Aujourd'hui"
          value={formatSeconds(todaySeconds)}
          icon={
            <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
              <circle cx="9" cy="9" r="7.5"/><path d="M9 5v4l3 3"/>
            </svg>
          }
        />
        <KpiCard
          label="Cette semaine"
          value={formatSeconds(weekSeconds)}
          icon={
            <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
              <rect x="1" y="2.5" width="16" height="13" rx="1.5"/><path d="M5.5 2.5V1M12.5 2.5V1M1 7h16"/>
            </svg>
          }
        />
        <KpiCard
          label="Projets actifs"
          value={String(activeProjects)}
          icon={
            <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
              <path d="M2 4h14M2 9h10M2 14h12"/>
            </svg>
          }
        />
      </div>

      {/* Timer actif */}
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

      {/* Projets */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Mes projets</h2>
            <p className="text-sm text-muted-foreground">Accédez rapidement à vos projets actifs.</p>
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
            <CardContent className="py-8 text-center">
              <p className="text-sm text-muted-foreground">Aucun projet actif. Créez votre premier projet.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </div>
        )}
      </section>

      {/* Calendrier d'activité */}
      <ActivityCalendar entries={calendarEntries} currentUserId={user?.id ?? ''} />

      {/* Activité récente */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">Activité récente</h2>
            <p className="text-sm text-muted-foreground">Vos dernières sessions de travail.</p>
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
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">Tâche</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">Projet</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wider text-muted-foreground">Date</th>
                    <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wider text-muted-foreground">Durée</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {completedEntries.slice(0, 20).map((entry) => (
                    <tr key={entry.id} className="transition-colors hover:bg-muted/40">
                      <td className="max-w-[180px] truncate px-5 py-3.5 font-medium">{entry.branches.name}</td>
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/projects/${entry.branches.projects.slug}`}
                          className="text-muted-foreground hover:text-foreground hover:underline"
                        >
                          {entry.branches.projects.name}
                        </Link>
                      </td>
                      <td className="px-5 py-3.5 text-muted-foreground">
                        {new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(entry.started_at))}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono font-semibold tabular-nums">
                        {formatSeconds(entry.duration_seconds ?? 0)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </section>

    </div>
  )
}

function KpiCard({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <Card>
      <CardContent className="pt-5 pb-5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</p>
          <span className="text-[#0D9488]">{icon}</span>
        </div>
        <p className="mt-2 font-display text-2xl font-bold tracking-tight">{value}</p>
      </CardContent>
    </Card>
  )
}

function ProjectCard({ project }: { project: ProjectWithMemberCount }) {
  return (
    <Link href={`/projects/${project.slug}`} className="block">
      <Card className="h-full cursor-pointer transition-shadow hover:shadow-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{project.name}</CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-between gap-2">
          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
              project.status === 'active'
                ? 'bg-[#F0FDFA] text-[#0D9488]'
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
