import Link from 'next/link'
import { signOut } from '@/app/(auth)/login/actions'
import { createServerClient } from '@/lib/supabase/server'
import { getProjects } from '@/lib/queries'
import { SidebarTimerButton } from '@/components/sidebar-timer-button'
import { ActiveTimerBadge } from '@/components/active-timer-badge'
import type { TimeEntry } from '@/types/database'

interface SidebarProps {
  initialActiveTimer?: TimeEntry | null
}

export async function Sidebar({ initialActiveTimer = null }: SidebarProps) {
  const supabase = await createServerClient()
  const { data: { user } } = await supabase.auth.getUser()
  const projects = await getProjects(supabase)
  const { data: profile } = user
    ? await supabase.from('profiles').select('full_name').eq('id', user.id).maybeSingle()
    : { data: null }
  const displayName = profile?.full_name || user?.email || 'Mon profil'

  return (
    <aside className="flex w-56 flex-shrink-0 flex-col bg-[#0F172A] px-3 py-5 min-h-screen">

      {/* Logo */}
      <div className="mb-6 flex items-center gap-3 px-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0D9488] flex-shrink-0">
          <svg width="16" height="16" fill="none" stroke="white" strokeWidth="2" aria-hidden="true">
            <circle cx="8" cy="8" r="6.5"/>
            <path d="M8 4.5v3.5l2.5 2.5"/>
          </svg>
        </div>
        <span className="font-display text-[15px] font-bold text-white">TimeTrack</span>
      </div>

      {/* Nav principale */}
      <nav className="flex-1 space-y-0.5">
        <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-widest text-white/30">Menu</p>

        <NavLink href="/dashboard" icon={
          <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75"><rect x="1" y="1" width="5.5" height="5.5" rx="1.5"/><rect x="8.5" y="1" width="5.5" height="5.5" rx="1.5"/><rect x="1" y="8.5" width="5.5" height="5.5" rx="1.5"/><rect x="8.5" y="8.5" width="5.5" height="5.5" rx="1.5"/></svg>
        }>Dashboard</NavLink>

        <NavLink href="/projects" icon={
          <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75"><path d="M2 3h11M2 7.5h8M2 12h10"/></svg>
        }>Projets</NavLink>

        <NavLink href="/timer" icon={
          <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75"><circle cx="7.5" cy="7.5" r="6"/><path d="M7.5 4v3.5l2.5 2.5"/></svg>
        }>Timers</NavLink>

        <NavLink href="/calendar" icon={
          <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75"><rect x="1" y="2" width="13" height="11" rx="1.5"/><path d="M5 2V1M10 2V1M1 6h13"/></svg>
        }>Calendrier</NavLink>

        {/* Timer actif */}
        {user && (
          <div className="pt-2">
            <ActiveTimerBadge initialEntry={initialActiveTimer} userId={user.id} />
          </div>
        )}

        <SidebarTimerButton projects={projects} />
      </nav>

      {/* Bas : profil + déco */}
      <div className="mt-4 border-t border-white/10 pt-4 space-y-0.5">
        <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-widest text-white/30">Compte</p>

        <NavLink href="/profile" icon={
          <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75"><circle cx="7.5" cy="5" r="3"/><path d="M1.5 14c0-3.3 2.7-6 6-6s6 2.7 6 6"/></svg>
        }>{displayName.length > 18 ? displayName.slice(0, 18) + '…' : displayName}</NavLink>

        <NavLink href="/settings" icon={
          <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75"><circle cx="7.5" cy="7.5" r="2"/><path d="M7.5 1v2M7.5 12v2M1 7.5h2M12 7.5h2M2.9 2.9l1.4 1.4M10.7 10.7l1.4 1.4M2.9 12.1l1.4-1.4M10.7 4.3l1.4-1.4"/></svg>
        }>Paramètres</NavLink>

        <form action={signOut}>
          <button
            type="submit"
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-white/50 transition-colors hover:bg-white/5 hover:text-white/80"
          >
            <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><path d="M10 2h3v11h-3M6 5l-3 3 3 3M3 8h7"/></svg>
            Déconnexion
          </button>
        </form>
      </div>
    </aside>
  )
}

function NavLink({ href, icon, children }: { href: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-white/60 transition-colors hover:bg-white/6 hover:text-white/90 [&.active]:bg-[rgba(13,148,136,0.15)] [&.active]:text-[#14B8A6]"
    >
      <span className="flex-shrink-0">{icon}</span>
      {children}
    </Link>
  )
}
