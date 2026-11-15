import type { ReactNode } from 'react'
import { Sidebar } from '@/components/sidebar'
import { createServerClient } from '@/lib/supabase/server'
import { getActiveTimer } from '@/lib/timer'

/**
 * Layout for authenticated app routes.
 * Pre-fetches the active timer so the sidebar badge has data on first render
 * (avoids a flash of "no timer" before the client subscribes to Realtime).
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const supabase = await createServerClient()
  const initialActiveTimer = await getActiveTimer(supabase)

  return (
    <div className="flex min-h-screen">
      <Sidebar initialActiveTimer={initialActiveTimer} />

      {/* Main content */}
      <main className="flex-1 overflow-y-auto bg-background p-8">{children}</main>
    </div>
  )
}
