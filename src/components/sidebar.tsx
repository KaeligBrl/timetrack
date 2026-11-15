import Link from 'next/link'
import { signOut } from '@/app/(auth)/login/actions'
import { Button } from '@/components/ui/button'
import { createServerClient } from '@/lib/supabase/server'

/**
 * Application sidebar — async Server Component.
 * Renders a logo, navigation links, active-timer badge placeholder,
 * "Lancer le timer" button (disabled until StartTimerModal is built),
 * the authenticated user's email, and a sign-out button.
 */
export async function Sidebar() {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()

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

        {/* Active-timer-badge placeholder — replaced when timer feature ships */}
        <div className="px-3 py-1 text-xs text-muted-foreground">
          Aucun timer actif
        </div>

        {/* "Lancer le timer" — disabled until StartTimerModal is implemented */}
        <Button disabled className="w-full justify-start" variant="outline" size="sm">
          Lancer le timer
        </Button>
      </nav>

      {/* User identity + sign-out */}
      <div className="space-y-1">
        {user && (
          <p className="truncate px-3 py-1 text-xs text-muted-foreground">
            {user.email}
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
