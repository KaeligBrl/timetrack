import { redirect } from 'next/navigation'
import Link from 'next/link'
import { createServerClient } from '@/lib/supabase/server'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { PreferencesForm } from './preferences-form'
import { SettingsTabs } from './settings-tabs'
import { setProjectStatusAction } from './actions'

type ProjectRow = {
  id: string
  name: string
  slug: string
  status: 'active' | 'archived'
  created_by: string
}

type MembershipRow = { project_id: string; user_id: string }

export default async function SettingsPage() {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: memberships } = await supabase.from('project_members').select('project_id, user_id').eq('user_id', user.id)
  const projectIds = (memberships ?? []).map((membership) => membership.project_id)
  let projects: ProjectRow[] = []
  if (projectIds.length) {
    const { data } = await supabase.from('projects').select('id, name, slug, status, created_by').in('id', projectIds).order('name')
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

  const teamContent = projects.length === 0 ? (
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
  )

  const projectsContent = (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Mes projets</CardTitle>
        <CardDescription>Consultez vos projets et archivez ceux qui sont terminés.</CardDescription>
      </CardHeader>
      <CardContent className="divide-y p-0">
        {projects.length === 0 ? <p className="p-6 text-sm text-muted-foreground">Aucun projet à afficher.</p> : projects.map((project) => (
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
  )

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Paramètres</h1>
        <p className="mt-1 text-sm text-muted-foreground">Configurez votre espace de travail TimeTrack.</p>
      </div>
      <SettingsTabs tabs={[
        { id: 'preferences', label: 'Préférences', content: <PreferencesForm /> },
        { id: 'team', label: 'Équipe', content: teamContent },
        { id: 'projects', label: 'Projets', content: projectsContent },
      ]} />
    </div>
  )
}
