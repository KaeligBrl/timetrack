import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import Link from 'next/link'

export const metadata: Metadata = { title: 'Paramètres' }
import { createServerClient } from '@/lib/supabase/server'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { PreferencesForm } from './preferences-form'
import { SettingsTabs } from './settings-tabs'
import { setProjectStatusAction } from './actions'
import { DeleteUserButton } from './delete-user-button'
import { AddMemberForm } from './add-member-form'
import { MemberAdmin } from './member-admin'
import { MemberClients } from './member-clients'
import { NoBudgetClients } from './no-budget-clients'

type ProjectRow = { id: string; name: string; slug: string; status: 'active' | 'archived'; created_by: string; no_budget: boolean }
type Profile = { id: string; first_name: string | null; last_name: string | null; full_name: string | null; email: string | null }

function getDisplayName(p: Profile): string {
  if (p.first_name) return p.first_name
  if (p.full_name) return p.full_name.split(' ')[0]
  if (p.email) return p.email
  return 'Membre'
}

export default async function SettingsPage() {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: memberships } = await supabase.from('project_members').select('project_id, user_id').eq('user_id', user.id)
  const projectIds = (memberships ?? []).map((m) => m.project_id)
  let projects: ProjectRow[] = []
  if (projectIds.length) {
    const { data } = await supabase.from('projects').select('id, name, slug, status, created_by, no_budget').in('id', projectIds).order('name')
    projects = (data ?? []) as ProjectRow[]
  }
  const { data: allProfiles } = await supabase.from('profiles').select('id, first_name, last_name, full_name, email').order('full_name')
  const profiles: Profile[] = (allProfiles ?? []) as Profile[]

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data: statusRows } = await (supabase as any).rpc('team_status')
  const team = new Map(((statusRows ?? []) as { user_id: string; is_admin: boolean; has_mfa: boolean | null }[]).map((r) => [r.user_id, r]))
  const iAmAdmin = !!team.get(user.id)?.is_admin

  const teamContent = (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Equipe</h2>
        <p className="text-sm text-muted-foreground">Tous les comptes de l&apos;espace de travail.</p>
      </div>
      {iAmAdmin ? <AddMemberForm /> : <p className="text-sm text-muted-foreground">Seuls les admins peuvent ajouter ou supprimer un compte.</p>}
      <Card>
        <CardContent className="divide-y p-0">
          {profiles.length === 0 && (
            <p className="p-6 text-sm text-muted-foreground">Aucun membre à afficher.</p>
          )}
          {profiles.map((profile) => (
            <div key={profile.id} className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {getDisplayName(profile)}{profile.id === user.id ? ' (vous)' : ''}
                  {team.get(profile.id)?.is_admin && <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-xs text-primary">Admin</span>}
                  {team.get(profile.id)?.has_mfa && <span className="ml-2 text-xs text-green-700 dark:text-green-400">✓ Double authentification</span>}
                </p>
                {profile.email && (
                  <p className="truncate text-xs text-muted-foreground">{profile.email}</p>
                )}
              </div>
              {profile.id === user.id && (
                <Link href="/profile" className="text-sm font-medium underline-offset-4 hover:underline">✎ Modifier</Link>
              )}
              {iAmAdmin && profile.id !== user.id && (
                <span className="flex items-center gap-3">
                  <MemberClients userId={profile.id} name={getDisplayName(profile)} />
                  <MemberAdmin userId={profile.id} isAdmin={!!team.get(profile.id)?.is_admin} hasMfa={!!team.get(profile.id)?.has_mfa} />
                  <DeleteUserButton userId={profile.id} name={getDisplayName(profile)} />
                </span>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )

  const projectsContent = (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Clients</h2>
        <p className="text-sm text-muted-foreground">Consultez vos clients et archivez ceux qui sont terminés.</p>
      </div>
      {projects.length > 0 && <NoBudgetClients clients={projects.map((p) => ({ id: p.id, name: p.name, no_budget: !!p.no_budget }))} />}
      <Card>
        <CardContent className="divide-y p-0">
          {projects.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">Aucun client à afficher.</p>
          ) : projects.map((project) => (
            <div key={project.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <Link href={`/clients/${project.slug}`} className="truncate text-sm font-medium hover:underline">
                  {project.name}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {project.status === 'active' ? 'Actif' : 'Archivé'} &middot; {project.created_by === user.id ? 'Vous êtes administrateur' : 'Client partagé'}
                </p>
              </div>
              {project.created_by === user.id ? (
                <form action={setProjectStatusAction}>
                  <input type="hidden" name="project_id" value={project.id} />
                  <input type="hidden" name="status" value={project.status === 'active' ? 'archived' : 'active'} />
                  <Button type="submit" size="sm" variant="outline">
                    {project.status === 'active' ? 'Archiver' : 'Réactiver'}
                  </Button>
                </form>
              ) : (
                <span className="text-xs text-muted-foreground">Géré par le créateur</span>
              )}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Paramètres</h1>
        <p className="mt-1 text-sm text-muted-foreground">Configurez votre espace de travail Sheb’app.</p>
      </div>
      <SettingsTabs tabs={[
        { id: 'preferences', label: 'Préférences', content: <PreferencesForm /> },
        { id: 'team', label: 'Équipe', content: teamContent },
        { id: 'projects', label: 'Clients', content: projectsContent },
      ]} />
    </div>
  )
}
