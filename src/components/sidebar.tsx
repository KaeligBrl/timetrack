import Link from 'next/link'
import { signOut } from '@/app/(auth)/login/actions'
import { Button } from '@/components/ui/button'
import { createServerClient } from '@/lib/supabase/server'
import { getProjects } from '@/lib/queries'
import { SidebarTimerButton } from '@/components/sidebar-timer-button'
import { ActiveTimerBadge } from '@/components/active-timer-badge'
import type { TimeEntry } from '@/types/database'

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
  const { data: profile } = user ? await supabase.from('profiles').select('first_name, last_name').eq('id', user.id).maybeSingle() : { data: null }
  const displayName = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || user?.email || 'Mon profil'

  const linkClass = 'flex items-center rounded-md px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground'

  return (
    <aside className="flex w-56 flex-col border-r bg-card px-4 py-6">
      <div className="mb-8">
        <span className="text-lg font-semibold">TimeTrack</span>
      </div>

      <nav className="flex-1 space-y-2">
        <Link href="/dashboard" className={linkClass}>Projets</Link>
        <Link href="/profile" className={linkClass}>Mon profil</Link>
        <Link href="/settings" className={linkClass}>Paramètres</Link>

        {user && <ActiveTimerBadge initialEntry={initialActiveTimer} userId={user.id} />}
        <SidebarTimerButton projects={projects} />
      </nav>

      <div className="space-y-1">
        {user && <p className="truncate px-3 py-1 text-xs text-muted-foreground">{displayName}</p>}
        <form action={signOut}>
          <Button type="submit" variant="ghost" className="w-full justify-start text-muted-foreground">
            Se déconnecter
          </Button>
        </form>
      </div>
    </aside>
  )
}
