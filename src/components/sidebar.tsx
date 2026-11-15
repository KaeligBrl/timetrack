import Link from 'next/link'
import { signOut } from '@/app/(auth)/login/actions'
import { Button } from '@/components/ui/button'

/**
 * Application sidebar.
 * Renders a logo, navigation links, and a sign-out button.
 * This is a Server Component — no interactivity other than the sign-out form.
 */
export function Sidebar() {
  return (
    <aside className="flex w-56 flex-col border-r bg-card px-4 py-6">
      {/* Logo / brand */}
      <div className="mb-8">
        <span className="text-lg font-semibold">TimeTrack</span>
      </div>

      {/* Primary navigation */}
      <nav className="flex-1 space-y-1">
        <Link
          href="/dashboard"
          className="flex items-center rounded-md px-3 py-2 text-sm font-medium text-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
        >
          Projets
        </Link>
      </nav>

      {/* Sign-out */}
      <form action={signOut}>
        <Button
          type="submit"
          variant="ghost"
          className="w-full justify-start text-muted-foreground"
        >
          Se déconnecter
        </Button>
      </form>
    </aside>
  )
}
