import type { ReactNode } from 'react'
import { signOut } from '@/app/(auth)/login/actions'

/**
 * Layout for authenticated app routes.
 * Provides a minimal sidebar with a sign-out button.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen">
      {/* Sidebar */}
      <aside className="flex w-56 flex-col border-r bg-card px-4 py-6">
        <div className="mb-8">
          <span className="text-lg font-semibold">TimeTrack</span>
        </div>

        {/* Navigation placeholder — subsequent tasks will add links */}
        <nav className="flex-1 space-y-1" />

        {/* Sign-out */}
        <form action={signOut}>
          <button
            type="submit"
            className="w-full rounded-md px-3 py-2 text-left text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors"
          >
            Se déconnecter
          </button>
        </form>
      </aside>

      {/* Main content */}
      <main className="flex-1 p-6">{children}</main>
    </div>
  )
}
