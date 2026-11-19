'use client'

import Link from 'next/link'
import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { computeBranchStats } from '@/lib/budget'
import { formatSeconds } from '@/lib/utils'
import { stopTimerAction, startTimerAction } from '@/app/(app)/timer/actions'
import type { BranchWithStats } from '@/lib/queries'

const PAUSE_KEY = 'tt_paused_timer'

interface BranchCardProps {
  branch: BranchWithStats
  projectSlug: string
}

export function BranchCard({ branch, projectSlug }: BranchCardProps) {
  const { consumed_pct, remaining_seconds } = computeBranchStats({
    allocated_hours: branch.allocated_hours,
    logged_seconds: branch.logged_seconds,
  })

  const activeEntry = branch.active_entries[0] ?? null

  // ── Timer state ─────────────────────────────────────────────────────────────
  const [elapsed, setElapsed] = useState<number>(() =>
    activeEntry ? Math.floor((Date.now() - new Date(activeEntry.started_at).getTime()) / 1000) : 0
  )
  const [isPaused, setIsPaused] = useState(false)
  const [optimisticActive, setOptimisticActive] = useState(false)
  const pausedElapsedRef = useRef(0)
  const accumulatedRef = useRef(0)

  // Restore pause state from localStorage after mount (client-only, no SSR)
  useEffect(() => {
    if (activeEntry) return
    try {
      const raw = localStorage.getItem(PAUSE_KEY)
      if (!raw) return
      const p = JSON.parse(raw) as { branchId: string; accumulated: number }
      if (p.branchId === branch.id) {
        pausedElapsedRef.current = p.accumulated
        accumulatedRef.current = p.accumulated
        setElapsed(p.accumulated)
        setIsPaused(true)
      }
    } catch {}
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!activeEntry) {
      if (!isPaused && !optimisticActive) setElapsed(0)
      return
    }
    // Real entry arrived — clear optimistic flag but KEEP accumulated
    setIsPaused(false)
    setOptimisticActive(false)
    const acc = accumulatedRef.current  // 0 on fresh start, >0 after a resume
    const startMs = new Date(activeEntry.started_at).getTime()
    const update = () => setElapsed(acc + Math.floor((Date.now() - startMs) / 1000))
    update()
    const id = setInterval(update, 1000)
    return () => clearInterval(id)
  }, [activeEntry]) // eslint-disable-line react-hooks/exhaustive-deps

  // Tick elapsed while optimistically active (accumulated + time since resume)
  const resumedAtRef = useRef<number | null>(null)
  useEffect(() => {
    if (!optimisticActive) return
    resumedAtRef.current = Date.now()
    const acc = accumulatedRef.current
    const id = setInterval(() => {
      setElapsed(acc + Math.floor((Date.now() - resumedAtRef.current!) / 1000))
    }, 1000)
    return () => clearInterval(id)
  }, [optimisticActive])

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
  const [isResuming, startResumeTransition] = useTransition()
  const [startError, setStartError] = useState<string | null>(null)
  const router = useRouter()

  function handlePause() {
    startPauseTransition(async () => {
      const result = await stopTimerAction()
      if (!('error' in result)) {
        pausedElapsedRef.current = elapsed
        try {
          localStorage.setItem(PAUSE_KEY, JSON.stringify({
            branchId: branch.id,
            branchName: branch.name,
            projectName: '',
            accumulated: elapsed,
          }))
        } catch {}
        setIsPaused(true)
        // No router.refresh() — keep local paused UI visible
      }
    })
  }

  function handleResume() {
    // Show active state immediately — no flash
    accumulatedRef.current = pausedElapsedRef.current
    setIsPaused(false)
    setOptimisticActive(true)
    startResumeTransition(async () => {
      const result = await startTimerAction(branch.id)
      if (!('error' in result)) {
        try { localStorage.removeItem(PAUSE_KEY) } catch {}
        router.refresh() // real entry will replace optimistic when it arrives
      } else {
        // rollback
        setOptimisticActive(false)
        setIsPaused(true)
      }
    })
  }

  function handleStop() {
    startStopTransition(async () => {
      if (!isPaused) await stopTimerAction()
      try { localStorage.removeItem(PAUSE_KEY) } catch {}
      accumulatedRef.current = 0
      setIsPaused(false)
      setOptimisticActive(false)
      router.refresh()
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

  // ── Rendu timer ─────────────────────────────────────────────────────────────

  const showActive = (!!activeEntry || optimisticActive) && !isPaused
  const showPaused = isPaused
  const showStart = !activeEntry && !isPaused && !optimisticActive

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2">
            {branch.color && (
              <span className="inline-block w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: branch.color }} />
            )}
            {branch.name}
          </span>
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

        {/* Timer zone */}
        {showActive && (
          <div className="space-y-2">
            <p className="text-xs font-mono text-primary font-medium">
              ● En cours{activeUserName ? ` · ${activeUserName}` : ''} · {formatSeconds(elapsed)}
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline"
                className="h-6 flex-1 px-2 text-xs border-primary/30 text-primary hover:bg-primary/5"
                onClick={handlePause} disabled={isPausing || isStopping}>
                {isPausing ? '…' : '⏸ Pause'}
              </Button>
              <Button size="sm" variant="outline"
                className="h-6 flex-1 px-2 text-xs text-destructive border-destructive/30 hover:bg-destructive/5"
                onClick={handleStop} disabled={isStopping || isPausing}>
                {isStopping ? '…' : '■ Arrêter'}
              </Button>
            </div>
          </div>
        )}

        {showPaused && (
          <div className="space-y-2">
            <p className="text-xs font-mono text-muted-foreground font-medium">
              ⏸ En pause · {formatSeconds(pausedElapsedRef.current)}
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline"
                className="h-6 flex-1 px-2 text-xs border-primary/30 text-primary hover:bg-primary/5"
                onClick={handleResume} disabled={isResuming || isStopping}>
                {isResuming ? '…' : '▶ Reprendre'}
              </Button>
              <Button size="sm" variant="outline"
                className="h-6 flex-1 px-2 text-xs text-destructive border-destructive/30 hover:bg-destructive/5"
                onClick={handleStop} disabled={isStopping || isResuming}>
                {isStopping ? '…' : '■ Arrêter'}
              </Button>
            </div>
          </div>
        )}

        {showStart && (
          <div className="space-y-1">
            <Button size="sm" variant="outline"
              className="h-7 w-full text-xs text-primary border-primary/30 hover:bg-primary/5"
              onClick={handleStart} disabled={isStarting}>
              {isStarting ? 'Démarrage…' : '▶ Lancer le timer'}
            </Button>
            {startError && <p className="text-xs text-destructive">{startError}</p>}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
