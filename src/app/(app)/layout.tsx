import type { ReactNode } from 'react'
import { Sidebar } from '@/components/sidebar'
import { AvatarsProvider } from '@/components/avatars-context'
import { PreferencesSyncer } from '@/components/preferences-syncer'
import { createServerClient } from '@/lib/supabase/server'
import { accentVars } from '@/lib/accent'
import { RememberColors } from '@/components/remember-color'
import { getActiveTimer } from '@/lib/timer'

/**
 * Layout for authenticated app routes.
 * Pre-fetches the active timer so the sidebar badge has data on first render
 * (avoids a flash of "no timer" before the client subscribes to Realtime).
 */
export default async function AppLayout({ children }: { children: ReactNode }) {
  const supabase = await createServerClient()
  const initialActiveTimer = await getActiveTimer(supabase)
  const { data: { user } } = await supabase.auth.getUser()
  const { data: prof } = user
    ? await supabase.from('profiles').select('color').eq('id', user.id).maybeSingle()
    : { data: null }
  const theme = accentVars(prof?.color ?? null)
  const { data: people } = user ? await supabase.from('profiles').select('id, avatar_url, email, color') : { data: null }
  const team = (people ?? []) as { id: string; avatar_url: string | null; email: string | null; color: string | null }[]
  const avatarUrls = Object.fromEntries(team.flatMap((p) => (p.avatar_url ? [[p.id, p.avatar_url]] : [])))

  return (
    <AvatarsProvider urls={avatarUrls}>
    <div className="flex min-h-screen">
      {theme && <style>{`:root, .dark { ${theme} }`}</style>}
      <PreferencesSyncer />
      {team.length > 0 && <RememberColors team={team.map(({ email, color }) => ({ email, color }))} />}
      <Sidebar initialActiveTimer={initialActiveTimer} />

      {/* Main content */}
      <main className="flex-1 p-6">{children}</main>
    </div>
    </AvatarsProvider>
  )
}
