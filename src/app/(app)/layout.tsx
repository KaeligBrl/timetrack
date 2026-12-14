import type { ReactNode } from 'react'
import { Sidebar } from '@/components/sidebar'
import { AvatarsProvider } from '@/components/avatars-context'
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
  const { data: { user } } = await supabase.auth.getUser()
  const { data: prof } = user
    ? await supabase.from('profiles').select('color').eq('id', user.id).maybeSingle()
    : { data: null }
  const theme = accentVars(prof?.color ?? null)
  const { data: pics } = user ? await supabase.from('profiles').select('id, avatar_url').not('avatar_url', 'is', null) : { data: null }
  const avatarUrls = Object.fromEntries(((pics ?? []) as { id: string; avatar_url: string }[]).map((p) => [p.id, p.avatar_url]))

  return (
    <AvatarsProvider urls={avatarUrls}>
    <div className="flex min-h-screen">
      {theme && <style>{`:root, .dark { ${theme} }`}</style>}
      <PreferencesSyncer />
      <Sidebar initialActiveTimer={initialActiveTimer} />

      {/* Main content */}
      <main className="flex-1 p-6">{children}</main>
    </div>
    </AvatarsProvider>
  )
}

/** Couleur du profil (#RRGGBB) → variables shadcn --primary / --ring (format « h s% l% »). */
function accentVars(hex: string | null): string | null {
  const m = hex?.match(/^#?([0-9a-f]{6})$/i)
  if (!m) return null
  const n = parseInt(m[1], 16)
  const r = ((n >> 16) & 255) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255
  const max = Math.max(r, g, b), min = Math.min(r, g, b)
  const l = (max + min) / 2
  let h = 0, s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
    h *= 60
  }
  const hsl = `${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%`
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return `--primary: ${hsl}; --ring: ${hsl}; --primary-foreground: ${lum > 0.6 ? '222 47% 11%' : '0 0% 100%'};`
}
