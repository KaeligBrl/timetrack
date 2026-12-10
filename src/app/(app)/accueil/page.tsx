'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { MODULE_KEY, rememberModule, type ShebamModule } from '@/components/module-switch'

/** Écran de choix Timer / Tâches (ou redirection vers le module mémorisé). */
export default function AccueilPage() {
  const router = useRouter()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let m: string | null = null
    try { m = localStorage.getItem(MODULE_KEY) } catch { /* */ }
    if (m === 'tasks') router.replace('/taches')
    else if (m === 'timer') router.replace('/dashboard')
    else setReady(true)
  }, [router])

  const go = (m: ShebamModule) => { rememberModule(m); router.push(m === 'tasks' ? '/taches' : '/dashboard') }
  if (!ready) return null

  const card = 'flex flex-1 flex-col items-center gap-3 rounded-xl border bg-card p-10 text-center shadow-sm transition hover:border-primary hover:shadow-md'
  return (
    <div className="mx-auto flex max-w-3xl flex-col items-center gap-8 py-16">
      <h1 className="text-2xl font-semibold">Où veux-tu aller ?</h1>
      <div className="flex w-full flex-col gap-6 sm:flex-row">
        <button type="button" className={card} onClick={() => go('timer')}>
          <span className="text-5xl">⏱</span>
          <span className="text-lg font-semibold">Timer</span>
          <span className="text-sm text-muted-foreground">Suivre le temps passé sur les projets clients</span>
        </button>
        <button type="button" className={card} onClick={() => go('tasks')}>
          <span className="text-5xl">✅</span>
          <span className="text-lg font-semibold">Tâches</span>
          <span className="text-sm text-muted-foreground">La liste des choses à faire de l&apos;équipe</span>
        </button>
      </div>
    </div>
  )
}
