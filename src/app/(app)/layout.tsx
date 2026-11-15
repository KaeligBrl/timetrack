import type { ReactNode } from 'react'
import { Sidebar } from '@/components/sidebar'
import { PreferencesSyncer } from '@/components/preferences-syncer'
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
      <PreferencesSyncer />
      <Sidebar initialActiveTimer={initialActiveTimer} />

      {/* Main content */}
      <main className="flex-1 p-6">{children}</main>
    </div>
  )
}
