'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import type { ReactNode } from 'react'

export const MODULE_KEY = 'shebam_module'
export type ShebamModule = 'timer' | 'tasks'

export function rememberModule(m: ShebamModule | null) {
  try { if (m) localStorage.setItem(MODULE_KEY, m); else localStorage.removeItem(MODULE_KEY) } catch { /* stockage indisponible */ }
}

/** Sélecteur Timer / Tâches en haut de la sidebar. */
export function ModuleSwitch() {
  const router = useRouter()
  const onTasks = usePathname().startsWith('/taches')
  const go = (m: ShebamModule) => { rememberModule(m); router.push(m === 'tasks' ? '/taches' : '/dashboard') }
  const cls = (on: boolean) => `flex-1 rounded px-2 py-1.5 text-xs font-medium ${on ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'}`
  return (
    <div className="flex rounded-md bg-muted p-0.5">
      <button type="button" className={cls(!onTasks)} onClick={() => go('timer')}>⏱ Timer</button>
      <button type="button" className={cls(onTasks)} onClick={() => go('tasks')}>✅ To Do</button>
    </div>
  )
}

/** Affiche la navigation du module courant (selon l'URL). */
export function ModuleNav({ timer, tasks }: { timer: ReactNode; tasks: ReactNode }) {
  return <>{usePathname().startsWith('/taches') ? tasks : timer}</>
}

/** Navigation du module Tâches. */
export function TasksNav({ clients }: { clients: { name: string; open: number }[] }) {
  const linkClass = 'flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground'
  return (
    <>
      <Link href="/taches" className={linkClass}>Toutes les tâches</Link>
      <Link href="/taches?moi=1" className={linkClass}>Mes tâches</Link>
      <Link href="/taches/rdv" className={linkClass}>Rendez-vous</Link>
      <Link href="/taches/devis" className={linkClass}>Devis</Link>
      <Link href="/taches/listes" className={linkClass}>Listes</Link>
      <div className="pt-2">
        <p className="px-3 pb-1 text-xs font-semibold text-muted-foreground">Clients</p>
        {clients.length === 0 && <p className="px-3 py-1 text-xs text-muted-foreground">Aucune tâche ouverte</p>}
        {clients.map((c) => (
          <Link key={c.name} href={`/taches?client=${encodeURIComponent(c.name)}`} className={linkClass}>
            <span className="inline-block h-2.5 w-2.5 flex-shrink-0 rounded-full bg-primary" />
            <span className="flex-1 truncate">{c.name}</span>
            <span className="text-xs text-muted-foreground">{c.open}</span>
          </Link>
        ))}
      </div>
    </>
  )
}

/** Bouton de déconnexion qui oublie le module mémorisé. */
export function SignOutForm({ action, children }: { action: () => Promise<void>; children: ReactNode }) {
  return <form action={action} onSubmit={() => rememberModule(null)}>{children}</form>
}
