'use client'

import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { StartTimerModal } from '@/components/start-timer-modal'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { stopTimerAction } from '@/app/(app)/timer/actions'
import { createBrowserClient } from '@/lib/supabase/client'
import { formatSeconds } from '@/lib/utils'
import type { Project, TimeEntry } from '@/types/database'

interface DashboardTimerProps {
  projects: Project[]
  initialEntry: TimeEntry | null
  projectName: string | null
  branchName: string | null
  userId: string
}

/** Large, always-visible timer panel for the main dashboard. */
export function DashboardTimer({
  projects,
  initialEntry,
  projectName,
  branchName,
  userId,
}: DashboardTimerProps) {
  const [entry, setEntry] = useState<TimeEntry | null>(initialEntry)
  const [elapsed, setElapsed] = useState(0)
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  useEffect(() => {
    setEntry(initialEntry)
  }, [initialEntry])

  useEffect(() => {
    if (!entry) {
      setElapsed(0)
      return
    }

    const startedAt = new Date(entry.started_at).getTime()
    const updateElapsed = () => {
      setElapsed(Math.max(0, Math.floor((Date.now() - startedAt) / 1000)))
    }

    updateElapsed()
    const interval = setInterval(updateElapsed, 1000)
    return () => clearInterval(interval)
  }, [entry])

  useEffect(() => {
    if (!userId) return

    const supabase = createBrowserClient()
    const channel = supabase
      .channel('dashboard-timer:' + userId)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'time_entries',
          filter: 'user_id=eq.' + userId,
        },
        () => router.refresh(),
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [router, userId])

  function handleStop() {
    setError(null)
    startTransition(async () => {
      const result = await stopTimerAction()
      if ('error' in result && result.error !== 'no_active_timer') {
        setError('Impossible d’arrêter le chronomètre. Réessayez.')
        return
      }
      router.refresh()
    })
  }

  return (
    <Card className="overflow-hidden border-primary/20 shadow-sm">
      <CardContent className="flex flex-col items-center gap-5 px-6 py-8 text-center sm:px-10 sm:py-10">
        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <span className={`h-2 w-2 rounded-full ${entry ? 'animate-pulse bg-green-500' : 'bg-muted-foreground/40'}`} />
          {entry ? 'CHRONOMÈTRE EN COURS' : 'PRÊT À SUIVRE VOTRE TEMPS ?'}
        </div>

        <div className="font-mono text-5xl font-semibold tracking-tight tabular-nums sm:text-6xl">
          {formatSeconds(elapsed)}
        </div>

        {entry ? (
          <>
            <div className="space-y-1">
              <p className="text-base font-semibold">
                {branchName ?? 'Tâche en cours'}
              </p>
              <p className="text-sm text-muted-foreground">
                {projectName ?? 'Projet'}
              </p>
            </div>
            <Button
              onClick={handleStop}
              disabled={isPending}
              className="min-w-36 bg-red-600 text-white hover:bg-red-700"
            >
              <span className="mr-2">■</span>
              {isPending ? 'Arrêt…' : 'Arrêter'}
            </Button>
          </>
        ) : (
          <>
            <p className="max-w-md text-sm text-muted-foreground">
              Sélectionnez un projet et une tâche pour commencer à enregistrer votre temps.
            </p>
            <div className="w-full max-w-xs">
              <StartTimerModal projects={projects} />
            </div>
          </>
        )}

        {error && <p className="text-sm text-destructive">{error}</p>}
      </CardContent>
    </Card>
  )
}
