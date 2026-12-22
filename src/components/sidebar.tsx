import Link from 'next/link'
import { signOut } from '@/app/(auth)/login/actions'
import { Button } from '@/components/ui/button'
import { createServerClient } from '@/lib/supabase/server'
import { getProjects } from '@/lib/queries'
import { SidebarTimerButton } from '@/components/sidebar-timer-button'
import { ActiveTimerBadge } from '@/components/active-timer-badge'
import { CreateProjectDialog } from '@/components/create-project-dialog'
import { RefreshButton } from '@/components/refresh-button'
import { SidebarAccordion } from '@/components/sidebar-accordion'
import { getRegisteredProjectMembers } from '@/lib/project-members'
import type { TimeEntry } from '@/types/database'
import { ModuleSwitch, ModuleNav, TasksNav, SignOutForm } from '@/components/module-switch'
import { getTasks } from '@/lib/tasks-data'
import { openByClient } from '@/lib/tasks'
import { NotificationBell } from '@/components/notification-bell'

interface SidebarProps {
  /** Pre-fetched active timer entry from the app layout — avoids a first-render flash. */
  initialActiveTimer?: TimeEntry | null
}

/**
 * Application sidebar — async Server Component.
 * Renders the main navigation, active timer, authenticated user and sign-out.
 */
export async function Sidebar({ initialActiveTimer = null }: SidebarProps) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  const projects = await getProjects(supabase)
  // Clients sans budget (nous-mêmes, associations) : groupe « Agence » au-dessus des clients
  const agency = projects.filter((p) => (p as { no_budget?: boolean }).no_budget)
  const clients = projects.filter((p) => !(p as { no_budget?: boolean }).no_budget)
  const availableUsers = await getRegisteredProjectMembers(supabase).catch(() => [])
  const { data: profile } = user ? await supabase.from('profiles').select('first_name, last_name, color').eq('id', user.id).maybeSingle() : { data: null }
  // Clients avec des tâches ouvertes (module Tâches)
  const taskClients = openByClient(await getTasks(supabase).catch(() => []))
  const displayName = [profile?.first_name].filter(Boolean).join(' ') || user?.email || 'Mon profil'

  // Version déployée : commit Git fourni par Vercel au build.
  const commitSha = process.env.VERCEL_GIT_COMMIT_SHA ?? null

  const linkClass = 'flex items-center rounded-md px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground'

  return (
    <aside className="flex w-56 flex-col border-r bg-card px-4 py-6">
      <div className="mb-4 flex items-center justify-between">
        <span className="text-lg font-semibold">Sheb’app</span>
        <NotificationBell />
      </div>
      <div className="mb-6"><ModuleSwitch /></div>

      <nav className="flex-1 space-y-2">
        <ModuleNav tasks={<TasksNav clients={taskClients} />} timer={<>
        <Link href="/dashboard" className={linkClass}>Dashboard</Link>
        <Link href="/rapports" className={linkClass}>Rapports</Link>

        {agency.length > 0 && (
          <SidebarAccordion storageKey="shebam_agency_clients_open"
            title={<span className="text-xs font-semibold text-muted-foreground">Agence <span className="font-normal">({agency.length})</span></span>}>
            {agency.map((project) => (
              <Link key={project.id} href={`/clients/${project.slug}`} className={`${linkClass} gap-2`}>
                <span className="inline-block h-2.5 w-2.5 flex-shrink-0 rounded-full bg-primary"
                  style={project.color ? { background: project.color } : undefined} />
                <span className="truncate">{project.name}</span>
              </Link>
            ))}
          </SidebarAccordion>
        )}

        <SidebarAccordion storageKey="shebam_timer_clients_open"
          title={<Link href="/clients" className="text-xs font-semibold text-muted-foreground hover:text-foreground">Clients <span className="font-normal">({clients.length})</span></Link>}
          actions={<span className="flex items-center gap-1">
            <RefreshButton title="Actualiser la liste des clients" />
            <CreateProjectDialog availableUsers={availableUsers} compact />
          </span>}>
          {clients.length === 0 ? (
            <p className="px-3 py-1 text-xs text-muted-foreground">Aucun client</p>
          ) : (
            clients.map((project) => (
              <Link key={project.id} href={`/clients/${project.slug}`} className={`${linkClass} gap-2`}>
                <span
                  className="inline-block h-2.5 w-2.5 flex-shrink-0 rounded-full bg-primary"
                  style={project.color ? { background: project.color } : undefined}
                />
                <span className="truncate">{project.name}</span>
              </Link>
            ))
          )}
        </SidebarAccordion>

        {user && <ActiveTimerBadge initialEntry={initialActiveTimer} userId={user.id} />}
        <SidebarTimerButton projects={projects} />
        </>} />
      </nav>

      <div className="space-y-1">
        <div className="space-y-1 border-t pt-2">
          <Link href="/identifiants" className={linkClass}>Identifiants</Link>
          <Link href="/settings" className={linkClass}>Paramètres</Link>
        </div>
        {user && (
          <Link href="/profile" title="Mon profil" className="flex items-center gap-2 truncate rounded-md px-3 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground">
            <span
              className="inline-block h-2.5 w-2.5 flex-shrink-0 rounded-full bg-primary"
              style={profile?.color ? { background: profile!.color! } : undefined}
            />
            {displayName}
          </Link>
        )}
        <Link
          href="/nouveautes"
          className="block px-3 text-[10px] text-muted-foreground hover:text-foreground hover:underline"
          title="Voir les nouveautés"
        >
          Sheb’app web · {commitSha ? commitSha.slice(0, 7) : 'dev'} — Nouveautés
        </Link>
        <SignOutForm action={signOut}>
          <Button type="submit" variant="ghost" className="w-full justify-start text-muted-foreground">
            Se déconnecter
          </Button>
        </SignOutForm>
      </div>
    </aside>
  )
}
