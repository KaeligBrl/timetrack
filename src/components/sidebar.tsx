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
 * Renders a logo, navigation links, the active-timer badge (Realtime + fallback poll),
 * "Lancer le timer" modal trigger, the authenticated user's email,
 * and a sign-out button.
 */
export async function Sidebar({ initialActiveTimer = null }: SidebarProps) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  const projects = await getProjects(supabase)
  const { data: profile } = user ? await supabase.from('profiles').select('first_name, last_name').eq('id', user.id).maybeSingle() : { data: null }
  const displayName = [profile?.first_name, profile?.last_name].filter(Boolean).join(' ') || user?.email || 'Mon profil'

  return (
    <aside className="flex w-56 flex-col border-r bg-card px-4 py-6">
      {/* Logo / brand */}
      <div className="mb-8">
        <span className="text-lg font-semibold">TimeTrack</span>
      </div>

      {/* Primary navigation */}
      <nav className="flex-1 space-y-2">
        <Link
          href="/dashboard"
          className="flex items-center rounded-md px-3 py-2 text-sm font-medium text-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
        >
          Projets
        </Link>

        <Link href="/profile" className="flex items-center rounded-md px-3 py-2 text-sm font-medium text-foreground hover:bg-accent hover:text-accent-foreground transition-colors">Mon profil</Link>

        {/* Active timer badge — Realtime with 5 s poll fallback */}
        {user && (
          <ActiveTimerBadge
            initialEntry={initialActiveTimer}
            userId={user.id}
          />
        )}

        {/* "Lancer le timer" — opens StartTimerModal */}
        <SidebarTimerButton projects={projects} />
      </nav>

      {/* User identity + sign-out */}
      <div className="space-y-1">
        {user && (
          <p className="truncate px-3 py-1 text-xs text-muted-foreground">
            {displayName}
          </p>
        )}
        <form action={signOut}>
          <Button
            type="submit"
            variant="ghost"
            className="w-full justify-start text-muted-foreground"
          >
            Se déconnecter
          </Button>
        </form>
      </div>
    </aside>
  )
}
