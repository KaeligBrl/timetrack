import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createServerClient } from '@/lib/supabase/server'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { PreferencesForm } from './preferences-form'
import { changePasswordAction, setProjectStatusAction } from './actions'

type ProjectRow = {
  id: string
  name: string
  slug: string
  status: 'active' | 'archived'
  created_by: string
}

type MembershipRow = { project_id: string; user_id: string }

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ password?: string }>
}) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: memberships } = await supabase
    .from('project_members')
    .select('project_id, user_id')
    .eq('user_id', user.id)

  const projectIds = (memberships ?? []).map((membership) => membership.project_id)
  let projects: ProjectRow[] = []
  if (projectIds.length > 0) {
    const { data } = await supabase
      .from('projects')
      .select('id, name, slug, status, created_by')
      .in('id', projectIds)
      .order('name')
    projects = (data ?? []) as ProjectRow[]
  }

  const { data: allMemberships } = projectIds.length
    ? await supabase.from('project_members').select('project_id, user_id').in('project_id', projectIds)
    : { data: [] as MembershipRow[] }

  const memberIds = [...new Set((allMemberships ?? []).map((membership) => membership.user_id))]
  const { data: profiles } = memberIds.length
    ? await supabase.from('profiles').select('id, first_name, last_name, full_name, email').in('id', memberIds)
    : { data: [] }

  const profileById = new Map((profiles ?? []).map((profile) => [profile.id, profile]))
  const params = await searchParams

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Paramètres</h1>
        <p className="mt-1 text-sm text-muted-foreground">Configurez votre espace de travail TimeTrack.</p>
      </div>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Préférences</h2>
          <p className="text-sm text-muted-foreground">Personnalisez l’affichage de votre application.</p>
        </div>
        <PreferencesForm />
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Équipe</h2>
          <p className="text-sm text-muted-foreground">Les membres avec lesquels vous partagez au moins un projet.</p>
        </div>
        {projects.length === 0 ? (
          <Card><CardContent className="py-8 text-sm text-muted-foreground">Vous ne faites partie d’aucun projet pour le moment.</CardContent></Card>
        ) : (
          <div className="space-y-4">
            {projects.map((project) => {
              const projectMembers = (allMemberships ?? []).filter((membership) => membership.project_id === project.id)
              return (
                <Card key={project.id}>
                  <CardHeader className="pb-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle className="text-base">{project.name}</CardTitle>
                      <span className="text-xs text-muted-foreground">{projectMembers.length} {projectMembers.length > 1 ? 'membres' : 'membre'}</span>
                    </div>
                    <CardDescription>Votre rôle : {project.created_by === user.id ? 'Administrateur du projet' : 'Membre'}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="divide-y">
                      {projectMembers.map((membership) => {
                        const profile = profileById.get(membership.user_id)
                        const name = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || profile?.full_name || profile?.email || 'Membre'
                        return (
                          <div key={membership.user_id} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium">{name}{membership.user_id === user.id ? ' (vous)' : ''}</p>
                              {profile?.email && <p className="truncate text-xs text-muted-foreground">{profile.email}</p>}
                            </div>
                            <span className="shrink-0 text-xs text-muted-foreground">{project.created_by === membership.user_id ? 'Admin' : 'Membre'}</span>
                          </div>
                        )
                      })}
                    </div>
                    <p className="mt-4 text-xs text-muted-foreground">L’ajout et le retrait des membres se gèrent depuis la page du projet.</p>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Projets</h2>
          <p className="text-sm text-muted-foreground">Consultez vos projets et archivez ceux qui sont terminés.</p>
        </div>
        <Card>
          <CardContent className="divide-y p-0">
            {projects.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">Aucun projet à afficher.</p>
            ) : projects.map((project) => (
              <div key={project.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0">
                  <Link href={`/projects/${project.slug}`} className="truncate text-sm font-medium hover:underline">{project.name}</Link>
                  <p className="text-xs text-muted-foreground">{project.status === 'active' ? 'Actif' : 'Archivé'} · {project.created_by === user.id ? 'Vous êtes administrateur' : 'Projet partagé'}</p>
                </div>
                {project.created_by === user.id ? (
                  <form action={setProjectStatusAction}>
                    <input type="hidden" name="project_id" value={project.id} />
                    <input type="hidden" name="status" value={project.status === 'active' ? 'archived' : 'active'} />
                    <Button type="submit" size="sm" variant="outline">{project.status === 'active' ? 'Archiver' : 'Réactiver'}</Button>
                  </form>
                ) : <span className="text-xs text-muted-foreground">Géré par le créateur</span>}
              </div>
            ))}
          </CardContent>
        </Card>
      </section>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Sécurité</h2>
          <p className="text-sm text-muted-foreground">Modifiez le mot de passe de votre compte.</p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Changer de mot de passe</CardTitle>
            <CardDescription>Choisissez un mot de passe d’au moins 8 caractères.</CardDescription>
          </CardHeader>
          <CardContent>
            {params.password === 'updated' && <p className="mb-4 text-sm text-green-700">Votre mot de passe a été modifié.</p>}
            {params.password === 'mismatch' && <p className="mb-4 text-sm text-destructive">Les deux mots de passe ne correspondent pas.</p>}
            {params.password === 'too-short' && <p className="mb-4 text-sm text-destructive">Le mot de passe doit contenir au moins 8 caractères.</p>}
            {params.password === 'error' && <p className="mb-4 text-sm text-destructive">Impossible de modifier le mot de passe. Réessayez.</p>}
            {params.projects === 'updated' && <p className="mb-4 text-sm text-green-700">Le statut du projet a été mis à jour.</p>}
            {params.projects === 'error' && <p className="mb-4 text-sm text-destructive">Impossible de modifier ce projet. Seul son créateur peut changer son statut.</p>}
            <form action={changePasswordAction} className="max-w-md space-y-4">
              <div className="space-y-2">
                <label htmlFor="new_password" className="text-sm font-medium">Nouveau mot de passe</label>
                <input id="new_password" name="new_password" type="password" minLength={8} autoComplete="new-password" required className="h-10 w-full rounded-md border bg-background px-3 text-sm" />
              </div>
              <div className="space-y-2">
                <label htmlFor="confirm_password" className="text-sm font-medium">Confirmer le mot de passe</label>
                <input id="confirm_password" name="confirm_password" type="password" minLength={8} autoComplete="new-password" required className="h-10 w-full rounded-md border bg-background px-3 text-sm" />
              </div>
              <Button type="submit">Mettre à jour le mot de passe</Button>
            </form>
          </CardContent>
        </Card>
      </section>
    </div>
  )
}
