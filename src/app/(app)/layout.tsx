import type { ReactNode } from 'react'
import { Sidebar } from '@/components/sidebar'
import { MobileShell } from '@/components/mobile-shell'
import { AvatarsProvider } from '@/components/avatars-context'
import { PageTransition } from '@/components/page-transition'
import { FestiveDecor, FestiveTop } from '@/components/festive-web'
import { RemindersWatch } from '@/components/reminders-web'
import { PreferencesSyncer } from '@/components/preferences-syncer'
import { createServerClient } from '@/lib/supabase/server'
import { accentVars } from '@/lib/accent'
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
  const { data: pics } = user ? await supabase.from('profiles').select('id, avatar_url').not('avatar_url', 'is', null) : { data: null }
  const avatarUrls = Object.fromEntries(((pics ?? []) as { id: string; avatar_url: string }[]).map((p) => [p.id, p.avatar_url]))

  return (
    <AvatarsProvider urls={avatarUrls}>
    <>
      {theme && <style>{`:root, .dark { ${theme} }`}</style>}
      <PreferencesSyncer />
      <FestiveDecor />
      <RemindersWatch />
      <MobileShell sidebar={<Sidebar initialActiveTimer={initialActiveTimer} />}>
        <FestiveTop /><PageTransition>{children}</PageTransition>
      </MobileShell>
    </>
    </AvatarsProvider>
  )
}
