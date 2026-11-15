import Link from 'next/link'
import { createServerClient } from '@/lib/supabase/server'
import { getProjects, type ProjectWithMemberCount } from '@/lib/queries'
import { getRegisteredProjectMembers, type ProjectMemberOption } from '@/lib/project-members'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CreateProjectDialog } from '@/components/create-project-dialog'

/**
 * Dashboard page — server component.
 * Loads the authenticated user's active projects and displays them as cards.
 */
export default async function DashboardPage() {
  const supabase = await createServerClient()
  let projects: ProjectWithMemberCount[] = []
  let availableUsers: ProjectMemberOption[] = []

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

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Projets</h1>
      </div>

      <div className="flex justify-end">
        <CreateProjectDialog availableUsers={availableUsers} />
      </div>

      {projects.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Aucun projet actif. Créez votre premier projet.
        </p>
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </section>
      )}
    </div>
  )
}

function ProjectCard({ project }: { project: ProjectWithMemberCount }) {
  return (
    <Link href={`/projects/${project.slug}`} className="block">
      <Card className="hover:shadow-md transition-shadow cursor-pointer h-full">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">{project.name}</CardTitle>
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
