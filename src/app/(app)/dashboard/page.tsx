import Link from 'next/link'
import { createServerClient } from '@/lib/supabase/server'
import { getProjects, type ProjectWithMemberCount } from '@/lib/queries'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { createProjectAction, addMemberAction, updateProfileAction } from './actions'

/**
 * Dashboard page — server component.
 * Loads the authenticated user's active projects and displays them as cards
 * with name, status and member count.
 * Also provides inline forms for creating a project and adding a member.
 */
export default async function DashboardPage() {
  const supabase = await createServerClient()
  let projects: ProjectWithMemberCount[] = []
  const { data: { user } } = await supabase.auth.getUser()
  const { data: profile } = user ? await supabase.from('profiles').select('first_name, last_name').eq('id', user.id).maybeSingle() : { data: null }

  try {
    projects = await getProjects(supabase)
  } catch (err) {
    // If the user is not authenticated, middleware will have redirected already.
    // Log unexpected errors; show empty state so the page still renders.
    console.error('[DashboardPage] Failed to load projects:', err)
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Projets</h1>
      </div>

      {/* User profile */}
      <section>
        <h2 className="mb-3 text-sm font-medium text-muted-foreground uppercase tracking-wide">Mon profil</h2>
        <form action={updateProfileAction} className="flex flex-col gap-3 max-w-md sm:flex-row">
          <Input name="first_name" placeholder="Prénom" defaultValue={profile?.first_name ?? ''} required />
          <Input name="last_name" placeholder="Nom" defaultValue={profile?.last_name ?? ''} required />
          <Button type="submit">Enregistrer</Button>
        </form>
      </section>

      {/* New project form */}
      <section>
        <h2 className="mb-3 text-sm font-medium text-muted-foreground uppercase tracking-wide">
          Nouveau projet
        </h2>
        <form action={createProjectAction} className="flex gap-3 max-w-md">
          <Input
            name="name"
            placeholder="Nom du projet"
            required
            className="flex-1"
          />
          <Button type="submit">Créer</Button>
        </form>
      </section>

      {/* Project list */}
      {projects.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Aucun projet actif. Créez-en un ci-dessus.
        </p>
      ) : (
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </section>
      )}

      {/* Add member form */}
      <section>
        <h2 className="mb-3 text-sm font-medium text-muted-foreground uppercase tracking-wide">
          Ajouter un membre
        </h2>
        <form action={addMemberAction} className="flex flex-col gap-3 max-w-md">
          <Input
            name="project_id"
            placeholder="UUID du projet"
            required
          />
          <Input
            name="user_id"
            placeholder="UUID de l'utilisateur"
            required
          />
          <Button type="submit" variant="secondary">
            Ajouter un membre
          </Button>
        </form>
      </section>
    </div>
  )
}

function ProjectCard({ project }: { project: ProjectWithMemberCount }) {
  return (
    <Link href={`/projects/${project.id}`} className="block">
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
