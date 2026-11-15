import Link from 'next/link'
import { createServerClient } from '@/lib/supabase/server'
import { getProjects, type ProjectWithMemberCount } from '@/lib/queries'
import { getRegisteredProjectMembers } from '@/lib/project-members'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CreateProjectDialog } from '@/components/create-project-dialog'

export default async function ProjectsPage() {
  const supabase = await createServerClient()

  const projects = await getProjects(supabase).catch(() => [] as ProjectWithMemberCount[])
  const availableUsers = await getRegisteredProjectMembers(supabase).catch(() => [])

  const active = projects.filter(p => p.status === 'active')
  const archived = projects.filter(p => p.status !== 'active')

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Projets</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {projects.length} {projects.length === 1 ? 'projet' : 'projets'} au total
          </p>
        </div>
        <CreateProjectDialog availableUsers={availableUsers} />
      </div>

      {projects.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-sm font-medium">Aucun projet</p>
            <p className="mt-1 text-sm text-muted-foreground">Créez votre premier projet pour commencer.</p>
          </CardContent>
        </Card>
      ) : (
        <>
          {active.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-base font-semibold text-muted-foreground uppercase tracking-wider text-xs">
                Actifs · {active.length}
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {active.map(p => <ProjectCard key={p.id} project={p} />)}
              </div>
            </section>
          )}

          {archived.length > 0 && (
            <section className="space-y-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Archivés · {archived.length}
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {archived.map(p => <ProjectCard key={p.id} project={p} />)}
              </div>
            </section>
          )}
        </>
      )}
    </div>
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
