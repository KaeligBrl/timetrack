import type { Metadata } from 'next'
import Link from 'next/link'
import { createServerClient } from '@/lib/supabase/server'
import { getProjects, type ProjectWithMemberCount } from '@/lib/queries'
import { getRegisteredProjectMembers } from '@/lib/project-members'
import { Card, CardContent } from '@/components/ui/card'
import { CreateProjectDialog } from '@/components/create-project-dialog'
import { formatSeconds } from '@/lib/utils'

export const metadata: Metadata = { title: 'Projets' }

type Summary = { allocated_seconds: number; actual_seconds: number; delta_seconds: number }
type Filter = 'tous' | 'en-cours' | 'termines'

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'tous', label: 'Tous' },
  { key: 'en-cours', label: 'En cours' },
  { key: 'termines', label: 'Terminés' },
]

/** Vue d'ensemble de tous les projets de l'utilisateur. */
export default async function ProjectsPage({ searchParams }: { searchParams: Promise<{ filtre?: string }> }) {
  const { filtre } = await searchParams
  const filter: Filter = filtre === 'en-cours' || filtre === 'termines' ? filtre : 'tous'
  const supabase = await createServerClient()

  let projects: ProjectWithMemberCount[] = []
  try {
    projects = await getProjects(supabase)
  } catch (err) {
    console.error('[ProjectsPage] Failed to load projects:', err)
  }
  const availableUsers = await getRegisteredProjectMembers(supabase).catch(() => [])

  const summaries = new Map<string, Summary>()
  await Promise.all(projects.map(async (p) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data } = await (supabase as any).rpc('get_project_time_summary', { p_project_id: p.id })
    const s = (Array.isArray(data) ? data[0] : data) as Summary | null
    if (s) summaries.set(p.id, s)
  }))

  const counts: Record<Filter, number> = {
    'tous': projects.length,
    'en-cours': projects.filter((p) => p.status !== 'completed').length,
    'termines': projects.filter((p) => p.status === 'completed').length,
  }
  const shown = projects
    .filter((p) => filter === 'tous' || (filter === 'termines' ? p.status === 'completed' : p.status !== 'completed'))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'))

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Projets</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {projects.length} {projects.length === 1 ? 'projet' : 'projets'}
          </p>
        </div>
        <CreateProjectDialog availableUsers={availableUsers} />
      </div>

      <div className="inline-flex rounded-md border bg-muted p-0.5 text-sm">
        {FILTERS.map((f) => (
          <Link
            key={f.key}
            href={f.key === 'tous' ? '/projects' : `/projects?filtre=${f.key}`}
            className={`rounded px-3 py-1 transition-colors ${filter === f.key ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
          >
            {f.label} ({counts[f.key]})
          </Link>
        ))}
      </div>

      {shown.length === 0 ? (
        <Card>
          <CardContent className="space-y-3 py-10 text-center">
            <p className="text-sm font-medium">
              {projects.length === 0 ? "Vous n'avez pas encore de projet." : 'Aucun projet dans cette catégorie.'}
            </p>
          </CardContent>
        </Card>
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((project) => (
            <ProjectCard key={project.id} project={project} summary={summaries.get(project.id) ?? null} />
          ))}
        </section>
      )}
    </div>
  )
}

function ProjectCard({ project, summary }: { project: ProjectWithMemberCount; summary: Summary | null }) {
  const pct = summary && summary.allocated_seconds > 0
    ? Math.round((summary.actual_seconds / summary.allocated_seconds) * 100)
    : 0
  const completed = project.status === 'completed'

  return (
    <Link href={`/projects/${project.slug}`} className="block">
      <Card className="h-full cursor-pointer transition-shadow hover:shadow-md">
        <CardContent className="space-y-4 pt-5">
          <div className="flex items-center gap-2">
            <span
              className="inline-block h-2.5 w-2.5 flex-shrink-0 rounded-full bg-primary"
              style={project.color ? { background: project.color } : undefined}
            />
            <span className="truncate font-semibold">{project.name}</span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono text-muted-foreground">
                {summary ? `${formatSeconds(summary.actual_seconds)} / ${formatSeconds(summary.allocated_seconds)}` : '—'}
              </span>
              {summary && <span className="font-medium">{pct} %</span>}
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-muted">
              <div
                className={`h-full rounded-full ${pct > 100 ? 'bg-red-500' : 'bg-primary'}`}
                style={{ width: `${Math.min(pct, 100)}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 text-xs">
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 font-medium ${
                completed
                  ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400'
                  : 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400'
              }`}
            >
              {completed ? 'Terminé' : 'En cours'}
            </span>
            {completed && summary ? (
              <span className={`font-mono font-semibold ${summary.delta_seconds >= 0 ? 'text-green-700 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                {summary.delta_seconds >= 0 ? '+' : '-'}{formatSeconds(Math.abs(summary.delta_seconds))}
              </span>
            ) : (
              <span className="text-muted-foreground">
                {project.member_count} {project.member_count === 1 ? 'membre' : 'membres'}
              </span>
            )}
          </div>
        </CardContent>
      </Card>
    </Link>
  )
}
