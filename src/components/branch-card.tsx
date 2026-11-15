'use client'

import Link from 'next/link'
import { useEffect, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { computeBranchStats } from '@/lib/budget'
import { formatSeconds } from '@/lib/utils'
import { stopTimerAction, startTimerAction } from '@/app/(app)/timer/actions'
import type { BranchWithStats } from '@/lib/queries'

interface BranchCardProps {
  branch: BranchWithStats
  projectSlug: string
}

/**
 * Client component — renders a branch's budget progress and assignee list.
 * When a timer is active on this branch, ticks the elapsed time every second
 * purely on the client (no server calls on each tick).
 */
export function BranchCard({ branch, projectSlug }: BranchCardProps) {
  const { consumed_pct, remaining_seconds } = computeBranchStats({
    allocated_hours: branch.allocated_hours,
    logged_seconds: branch.logged_seconds,
  })

  // Use the first active entry for display purposes
  const activeEntry = branch.active_entries[0] ?? null

  const [elapsed, setElapsed] = useState<number>(() => {
    if (!activeEntry) return 0
    return Math.floor(
      (Date.now() - new Date(activeEntry.started_at).getTime()) / 1000,
    )
  })

  useEffect(() => {
    if (!activeEntry) {
      setElapsed(0)
      return
    }
    const startMs = new Date(activeEntry.started_at).getTime()
    // Align to the next whole second so the display doesn't lag
    const id = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startMs) / 1000))
    }, 1000)
    return () => clearInterval(id)
  }, [activeEntry])

  // Find the name of the user currently running the active timer
  const activeAssignment = activeEntry
    ? branch.branch_assignments.find((a) => a.user_id === activeEntry.user_id)
    : null
  const activeUserName = activeEntry
    ? [activeAssignment?.profiles?.first_name, activeAssignment?.profiles?.last_name]
        .filter(Boolean)
        .join(' ') || activeAssignment?.profiles?.full_name || activeEntry.user_id
    : null

  const barWidth = Math.min(consumed_pct, 100)
  const [isStopping, startStopTransition] = useTransition()
  const [isStarting, startStartTransition] = useTransition()
  const [isPausing, startPauseTransition] = useTransition()
  const [startError, setStartError] = useState<string | null>(null)
  const router = useRouter()

  function handleStop() {
    startStopTransition(async () => {
      await stopTimerAction()
      try { localStorage.removeItem('tt_paused_timer') } catch {}
      router.refresh()
    })
  }

  function handlePause() {
    startPauseTransition(async () => {
      const result = await stopTimerAction()
      if (!('error' in result)) {
        try {
          localStorage.setItem('tt_paused_timer', JSON.stringify({
            branchId: branch.id,
            branchName: branch.name,
            projectName: '',
            accumulated: elapsed,
          }))
        } catch {}
        router.refresh()
      }
    })
  }

  function handleStart() {
    setStartError(null)
    startStartTransition(async () => {
      const result = await startTimerAction(branch.id)
      if ('error' in result) {
        setStartError(result.error === 'not_assigned' ? "Vous n'êtes pas assigné à cette tâche." : 'Impossible de démarrer.')
      } else {
        router.refresh()
      }
    })
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between gap-2 text-base">
          {branch.name}
          <Link href={`/projects/${projectSlug}/taches/${branch.id}`} className="text-xs font-normal text-muted-foreground hover:text-foreground">
            Détails →
          </Link>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Budget progress */}
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>{consumed_pct}% consommé</span>
            <span className="font-mono">{formatSeconds(remaining_seconds)} restant</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={`h-full transition-all ${consumed_pct > 100 ? 'bg-destructive' : 'bg-primary'}`}
              style={{ width: `${barWidth}%` }}
            />
          </div>
        </div>

        {/* Assignees */}
        {branch.branch_assignments.length > 0 ? (
          <ul className="space-y-0.5 text-xs text-muted-foreground">
            {branch.branch_assignments.map((a) => (
              <li key={a.user_id}>{[a.profiles?.first_name, a.profiles?.last_name].filter(Boolean).join(' ') || a.profiles?.full_name || a.user_id}</li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">Aucun membre assigné</p>
        )}

        {/* Active timer — ticks client-side */}
        {activeEntry ? (
          <div className="space-y-2">
            <p className="text-xs font-mono text-primary font-medium">
              ● En cours · {activeUserName} · {formatSeconds(elapsed)}
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                className="h-6 flex-1 px-2 text-xs border-primary/30 text-primary hover:bg-primary/5"
                onClick={handlePause}
                disabled={isPausing || isStopping}
              >
                {isPausing ? '…' : '⏸ Pause'}
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-6 flex-1 px-2 text-xs text-destructive border-destructive/30 hover:bg-destructive/5"
                onClick={handleStop}
                disabled={isStopping || isPausing}
              >
                {isStopping ? '…' : '■ Arrêter'}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-1">
            <Button
              size="sm"
              variant="outline"
              className="h-7 w-full text-xs text-primary border-primary/30 hover:bg-primary/5"
              onClick={handleStart}
              disabled={isStarting}
            >
              {isStarting ? 'Démarrage…' : '▶ Lancer le timer'}
            </Button>
            {startError && <p className="text-xs text-destructive">{startError}</p>}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
