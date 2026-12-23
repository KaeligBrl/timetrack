'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { StartTimerModal } from '@/components/start-timer-modal'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { stopTimerAction, startTimerAction } from '@/app/(app)/timer/actions'
import { createBrowserClient } from '@/lib/supabase/client'
import { formatSeconds } from '@/lib/utils'
import type { Project, TimeEntry } from '@/types/database'

const PAUSE_KEY = 'tt_paused_timer'

interface PausedState {
  branchId: string
  branchName: string
  projectName: string
  accumulated: number
}

function readPaused(): PausedState | null {
  try {
    const raw = localStorage.getItem(PAUSE_KEY)
    return raw ? (JSON.parse(raw) as PausedState) : null
  } catch {
    return null
  }
}

function writePaused(s: PausedState) {
  try { localStorage.setItem(PAUSE_KEY, JSON.stringify(s)) } catch {}
}

function clearPaused() {
  try { localStorage.removeItem(PAUSE_KEY) } catch {}
}

interface DashboardTimerProps {
  projects: Project[]
  initialEntry: TimeEntry | null
  projectName: string | null
  branchName: string | null
  userId: string
  /** Client sans budget : on peut décrire la tâche en cours */
  noBudget?: boolean
}

export function DashboardTimer({
  projects,
  initialEntry,
  projectName,
  branchName,
  userId,
  noBudget = false,
}: DashboardTimerProps) {
  const [entry, setEntry] = useState<TimeEntry | null>(initialEntry)
  const [elapsed, setElapsed] = useState(0)
  const [paused, setPaused] = useState<PausedState | null>(null)
  const [isPending, setIsPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const accumulatedRef = useRef(0)
  const router = useRouter()

  // Restore pause state from localStorage on mount
  useEffect(() => {
    if (!initialEntry) {
      const saved = readPaused()
      if (saved) setPaused(saved)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setEntry(initialEntry)
    // Active timer came back (e.g. started from another tab) → clear pause
    if (initialEntry) {
      clearPaused()
      setPaused(null)
    }
  }, [initialEntry])

  // Elapsed tick
  useEffect(() => {
    if (!entry) {
      if (!paused) setElapsed(0)
      return
    }

    const startedAt = new Date(entry.started_at).getTime()
    const acc = accumulatedRef.current
    const update = () => {
      setElapsed(acc + Math.max(0, Math.floor((Date.now() - startedAt) / 1000)))
    }
    update()
    const id = setInterval(update, 1000)
    return () => clearInterval(id)
  }, [entry, paused])

  // Realtime refresh
  useEffect(() => {
    if (!userId) return
    const supabase = createBrowserClient()
    const channel = supabase
      .channel('dashboard-timer:' + userId)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'time_entries', filter: 'user_id=eq.' + userId },
        () => router.refresh(),
      )
      .subscribe()
    return () => { void supabase.removeChannel(channel) }
  }, [router, userId])

  async function handlePause() {
    if (!entry) return
    setError(null)
    setIsPending(true)
    try {
      const result = await stopTimerAction()
      if ('error' in result) { setError('Impossible de mettre en pause.'); return }

      const state: PausedState = {
        branchId: entry.branch_id,
        branchName: branchName ?? 'Projet en cours',
        projectName: projectName ?? 'Client',
        accumulated: elapsed,
      }
      writePaused(state)
      accumulatedRef.current = elapsed
      setPaused(state)
      setEntry(null)
      router.refresh()
    } finally {
      setIsPending(false)
    }
  }

  async function handleResume() {
    if (!paused) return
    setError(null)
    setIsPending(true)
    try {
      const result = await startTimerAction(paused.branchId)
      if ('error' in result) { setError('Impossible de reprendre.'); return }

      accumulatedRef.current = paused.accumulated
      clearPaused()
      setPaused(null)
      setEntry(result as TimeEntry)
      router.refresh()
    } finally {
      setIsPending(false)
    }
  }

  async function handleStop() {
    setError(null)
    setIsPending(true)
    try {
      if (entry) {
        const result = await stopTimerAction()
        if ('error' in result && result.error !== 'no_active_timer') {
          setError("Impossible d'arrêter le chronomètre. Réessayez.")
          return
        }
      }
      accumulatedRef.current = 0
      clearPaused()
      setPaused(null)
      setEntry(null)
      setElapsed(0)
      router.refresh()
    } finally {
      setIsPending(false)
    }
  }

  // ── Rendu ────────────────────────────────────────────────────────────────────

  const isActive = !!entry
  const isPaused = !isActive && !!paused

  const displayBranchName = isActive ? branchName : paused?.branchName ?? null
  const displayProjectName = isActive ? projectName : paused?.projectName ?? null
  const displayElapsed = isPaused ? paused!.accumulated : elapsed

  return (
    <Card className="overflow-hidden border-primary/20 shadow-sm">
      <CardContent className="flex flex-col items-center gap-5 px-6 py-8 text-center sm:px-10 sm:py-10">

        {/* Statut */}
        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          {isActive && (
            <span className="h-2 w-2 animate-pulse rounded-full bg-green-500" />
          )}
          {isPaused && (
            <span className="h-2 w-2 rounded-full bg-amber-400" />
          )}
          {!isActive && !isPaused && (
            <span className="h-2 w-2 rounded-full bg-muted-foreground/40" />
          )}
          {isActive ? 'CHRONOMÈTRE EN COURS' : isPaused ? 'EN PAUSE' : 'PRÊT À SUIVRE VOTRE TEMPS ?'}
        </div>

        {/* Compteur */}
        <div className={`font-mono text-5xl font-semibold tracking-tight tabular-nums sm:text-6xl ${isPaused ? 'text-muted-foreground' : ''}`}>
          {formatSeconds(displayElapsed)}
        </div>

        {/* Infos projet */}
        {(isActive || isPaused) && displayBranchName && (
          <div className="space-y-1">
            <p className="text-base font-semibold">{displayBranchName}</p>
            <p className="text-sm text-muted-foreground">{displayProjectName ?? 'Client'}</p>
          </div>
        )}

        {isActive && entry && noBudget && <EntryNote key={entry.id} entryId={entry.id} initial={(entry as TimeEntry & { note?: string | null }).note ?? ''} />}

        {/* Boutons */}
        {isActive && (
          <div className="flex gap-3">
            <Button
              onClick={handlePause}
              disabled={isPending}
              variant="outline"
              className="min-w-32 border-primary/30 text-primary hover:bg-primary/5"
            >
              <span className="mr-2">⏸</span>
              {isPending ? 'Pause…' : 'Pause'}
            </Button>
            <Button
              onClick={handleStop}
              disabled={isPending}
              className="min-w-32 bg-red-600 text-white hover:bg-red-700"
            >
              <span className="mr-2">■</span>
              {isPending ? 'Arrêt…' : 'Arrêter'}
            </Button>
          </div>
        )}

        {isPaused && (
          <div className="flex gap-3">
            <Button
              onClick={handleResume}
              disabled={isPending}
              className="min-w-32"
            >
              <span className="mr-2">▶</span>
              {isPending ? 'Reprise…' : 'Reprendre'}
            </Button>
            <Button
              onClick={handleStop}
              disabled={isPending}
              variant="outline"
              className="min-w-32 border-red-200 text-red-600 hover:bg-red-50"
            >
              <span className="mr-2">■</span>
              {isPending ? 'Arrêt…' : 'Arrêter'}
            </Button>
          </div>
        )}

        {!isActive && !isPaused && (
          <>
            <p className="max-w-md text-sm text-muted-foreground">
              Sélectionnez un client et un projet pour commencer à enregistrer votre temps.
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

/** Ce que je fais pendant ce chrono : enregistré sur le temps en cours (visible ensuite dans le détail du projet). */
export function EntryNote({ entryId, initial }: { entryId: string; initial: string }) {
  const [value, setValue] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const [state, setState] = useState<'idle' | 'saving' | 'ok' | 'error'>('idle')

  async function save() {
    if (value.trim() === saved.trim()) return
    setState('saving')
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await (createBrowserClient().rpc as any)('set_entry_note', { p_entry_id: entryId, p_note: value })
    if (error) { setState('error'); return }
    setSaved(value)
    setState('ok')
  }

  return (
    <div className="w-full max-w-md space-y-1">
      <input value={value} onChange={(e) => { setValue(e.target.value); setState('idle') }} onBlur={save}
        onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
        placeholder="Sur quoi tu travailles ? (facultatif)" maxLength={200}
        className="h-9 w-full rounded-md border bg-background px-3 text-center text-sm" />
      <p className="h-4 text-xs text-muted-foreground">
        {state === 'saving' ? 'Enregistrement…' : state === 'ok' ? '✓ Enregistré' : state === 'error' ? <span className="text-destructive">Impossible d&apos;enregistrer</span> : ''}
      </p>
    </div>
  )
}
