'use client'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'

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
      <button type="button" className={cls(!onTasks)} onClick={() => go('timer')}><span style={{ fontSize: 9, marginRight: 4, verticalAlign: 1 }}>⏱</span>Timer</button>
      <button type="button" className={cls(onTasks)} onClick={() => go('tasks')}><span style={{ fontSize: 9, marginRight: 4, verticalAlign: 1 }}>✅</span>To Do</button>
    </div>
  )
}

/** Affiche la navigation du module courant (selon l'URL). */
export function ModuleNav({ timer, tasks }: { timer: ReactNode; tasks: ReactNode }) {
  return <>{usePathname().startsWith('/taches') ? tasks : timer}</>
}

/** Navigation du module Tâches. */
export function TasksNav({ clients }: { clients: { name: string; open: number }[] }) {
  const [open, setOpen] = useState(false)
  useEffect(() => { try { setOpen(localStorage.getItem('shebam_todo_clients_open') === '1') } catch { /* */ } }, [])
  const toggle = () => setOpen((o) => { try { localStorage.setItem('shebam_todo_clients_open', o ? '0' : '1') } catch { /* */ } return !o })
  const linkClass = 'flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground'
  return (
    <>
      <Link href="/taches" className={linkClass}>Toutes les tâches</Link>
      <Link href="/taches?moi=1" className={linkClass}>Mes tâches</Link>
      <Link href="/taches/rdv" className={linkClass}>Rendez-vous</Link>
      <Link href="/taches/devis" className={linkClass}>Devis</Link>
      <Link href="/taches/accompagnements" className={linkClass}>Accompagnements</Link>
      <div className="pt-2">
        <button type="button" onClick={toggle} aria-expanded={open}
          className="flex w-full items-center gap-1 px-3 pb-1 text-xs font-semibold text-muted-foreground hover:text-foreground">
          <span className={`inline-block transition-transform ${open ? 'rotate-90' : ''}`}>▸</span>
          Clients <span className="font-normal">({clients.length})</span>
        </button>
        {open && (<>
        {clients.length === 0 && <p className="px-3 py-1 text-xs text-muted-foreground">Aucune tâche ouverte</p>}
        {clients.map((c) => (
          <Link key={c.name} href={`/taches?client=${encodeURIComponent(c.name)}`} className={linkClass}>
            <span className="inline-block h-2.5 w-2.5 flex-shrink-0 rounded-full bg-primary" />
            <span className="flex-1 truncate">{c.name}</span>
            <span className="text-xs text-muted-foreground">{c.open}</span>
          </Link>
        ))}
        </>)}
      </div>
    </>
  )
}

/** Bouton de déconnexion qui oublie le module mémorisé. */
export function SignOutForm({ action, children }: { action: () => Promise<void>; children: ReactNode }) {
  return <form action={action} onSubmit={() => rememberModule(null)}>{children}</form>
}
