'use client'
import { HOURS_PER_DAY } from '@/lib/days'

import Link from 'next/link'
import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { computeBranchStats } from '@/lib/budget'
import { formatSeconds } from '@/lib/utils'
import { BranchHistory } from '@/components/branch-history'
import { BranchFiles } from '@/components/branch-files'
import type { BranchFile } from '@/lib/files'
import { BranchNotes, type BranchNote } from '@/components/branch-notes'
import { BranchCommentsInline, type InlineComment } from '@/components/branch-comments-inline'
import { stopTimerAction, startTimerAction } from '@/app/(app)/timer/actions'
import { EntryNote } from '@/components/dashboard-timer'
import { AiLink } from '@/components/ai-link'
import { updateBranchBudgetAction, completeBranchAction, reactivateBranchAction, addManualTimeToBranchAction } from '@/app/(app)/clients/[id]/actions'
import type { BranchWithStats } from '@/lib/queries'

const PAUSE_KEY = 'tt_paused_timer'

function formatEur(n: number) {
  return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' }).format(n)
}

interface BranchCardProps {
  branch: BranchWithStats
  projectSlug: string
  tauxHorairePerso?: number | null
  noBudget?: boolean
  canEdit?: boolean
  comments?: InlineComment[]
  notes?: BranchNote[]
  currentUserId?: string | null
  files?: BranchFile[]
  names?: Record<string, string>
}

export function BranchCard({ branch, projectSlug, tauxHorairePerso, noBudget = false, canEdit = false, comments = [], notes = [], currentUserId = null, files = [], names = {} }: BranchCardProps) {
  const monthly = branch.allocation_period === 'monthly'
  const used = monthly ? branch.month_logged_seconds : branch.logged_seconds
  const isAssigned = !!currentUserId && branch.branch_assignments.some((x) => x.user_id === currentUserId)
  const { consumed_pct, remaining_seconds } = computeBranchStats({
    allocated_hours: branch.allocated_hours,
    logged_seconds: used,
  })

  const activeEntry = branch.active_entries[0] ?? null

  // ── Saisie manuelle ────────────────────────────────────────────────────────
  const [showManual, setShowManual] = useState(false)
  const [manualHours, setManualHours] = useState('0')
  const [manualMinutes, setManualMinutes] = useState('0')
  const [manualDate, setManualDate] = useState(() => new Date().toISOString().split('T')[0])
  const [isSavingManual, startManualTransition] = useTransition()

  function handleManualSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData()
    formData.set('branch_id', branch.id)
    formData.set('project_slug', projectSlug)
    formData.set('hours', manualHours)
    formData.set('minutes', manualMinutes)
    formData.set('date', manualDate)
    startManualTransition(async () => {
      await addManualTimeToBranchAction(formData)
      setShowManual(false)
      setManualHours('0')
      setManualMinutes('0')
    })
  }

  // ── Terminer / Réactiver ────────────────────────────────────────────────────
  const [isTogglingStatus, startStatusTransition] = useTransition()

  function handleToggleStatus() {
    const formData = new FormData()
    formData.set('branch_id', branch.id)
    formData.set('project_slug', projectSlug)
    startStatusTransition(async () => {
      if (branch.status === 'completed') {
        await reactivateBranchAction(formData)
      } else {
        await completeBranchAction(formData)
      }
    })
  }

  // ── Budget inline edit ──────────────────────────────────────────────────────
  const [editingBudget, setEditingBudget] = useState(false)
  const [budgetOpen, setBudgetOpen] = useState(false)
  const [filesOpen, setFilesOpen] = useState(false)
  const [budgetValue, setBudgetValue] = useState(branch.budget_ht?.toString() ?? '')
  const [isSavingBudget, startBudgetTransition] = useTransition()

  function handleBudgetSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const formData = new FormData()
    formData.set('branch_id', branch.id)
    formData.set('project_slug', projectSlug)
    formData.set('budget_ht', budgetValue)
    startBudgetTransition(async () => {
      await updateBranchBudgetAction(formData)
      setEditingBudget(false)
    })
  }

  // ── Budget calculations ─────────────────────────────────────────────────────
  const ht = branch.budget_ht ?? 0
  const allocatedH = branch.allocated_hours
  const loggedH = branch.logged_seconds / 3600
  const tauxCible = tauxHorairePerso ?? (allocatedH > 0 && ht > 0 ? ht / allocatedH : 0)
  const tauxEffectif = ht > 0 && loggedH > 0 ? ht / loggedH : null
  const tauxEffectifBetter = tauxEffectif !== null && tauxCible > 0 && tauxEffectif > tauxCible
  const hasRenta = tauxCible > 0 && loggedH > 0 && ht > 0
  const coutReel = tauxCible * loggedH
  const marge = ht - coutReel
  const rentaPct = hasRenta ? Math.round((marge / ht) * 100) : 0
  const isOver = hasRenta && coutReel > ht
  const barPct = hasRenta ? Math.min((coutReel / ht) * 100, 100) : 0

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
    ? activeAssignment?.profiles?.first_name || activeAssignment?.profiles?.full_name?.split(' ')[0] || activeEntry.user_id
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
        setStartError(result.error === 'not_assigned' ? "Vous n'êtes pas assigné à ce projet." : 'Impossible de démarrer.')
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
    <Card className="relative overflow-hidden">
      {branch.status === 'completed' && (
        <div className="absolute inset-0 z-10 flex items-center justify-center gap-4 rounded-lg bg-green-500/20 backdrop-blur-[2px]">
          <span className="text-lg font-semibold text-green-800 dark:text-green-200">✓ Terminée</span>
          <button
            onClick={handleToggleStatus}
            disabled={isTogglingStatus}
            className="rounded-md border border-green-400 bg-white/80 px-3 py-1.5 text-sm font-medium text-green-800 hover:bg-white dark:bg-green-900/60 dark:text-green-200 dark:hover:bg-green-900"
          >
            {isTogglingStatus ? '…' : 'Reprendre'}
          </button>
        </div>
      )}
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center justify-between gap-2 text-base">
          <span className="flex items-center gap-2 flex-wrap">
            {branch.color && (
              <span className="inline-block w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: branch.color }} />
            )}
            {branch.name}
          </span>
          <Link href={`/clients/${projectSlug}/projets/${branch.id}`} className="text-xs font-normal text-muted-foreground hover:text-foreground">
            Détails →
          </Link>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Budget progress (heures) */}
        <div className="space-y-1">
          <div className="flex justify-between text-xs text-muted-foreground">
            {branch.allocated_hours > 0 && !noBudget ? (
              <>
                <span>{consumed_pct}% consommé{monthly ? ' ce mois' : ''}</span>
                <span className="font-mono">{formatSeconds(remaining_seconds)} restant{monthly ? ` / ${formatSeconds(branch.allocated_hours * 3600)} par mois` : ''}</span>
              </>
            ) : (
              <>
                <span>{noBudget ? 'Temps passé' : 'Sans temps alloué'}</span>
                <span className="font-mono">{formatSeconds(branch.logged_seconds)} passé</span>
              </>
            )}
          </div>
          {(branch.ai_seconds > 0 || isAssigned) && (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>🤖 Temps passé par l&apos;IA : <span className="font-mono">{formatSeconds(branch.ai_seconds)}</span></span>
              {isAssigned && <AiLink branchId={branch.id} aiSite={branch.ai_site ?? null} />}
            </div>
          )}
          {!noBudget && <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={`h-full transition-all ${consumed_pct > 100 ? 'bg-destructive' : 'bg-primary'}`}
              style={{ width: `${barWidth}%` }}
            />
          </div>}
        </div>

        <BranchCommentsInline branchId={branch.id} projectSlug={projectSlug} comments={comments} currentUserId={currentUserId}
          people={branch.branch_assignments.map((a) => ({ id: a.user_id, name: [a.profiles?.first_name].filter(Boolean).join(' ') || a.profiles?.full_name || 'Membre' }))} />
        <BranchNotes branchId={branch.id} projectSlug={projectSlug} notes={notes} currentUserId={currentUserId} />

        {/* Budget devis */}
        {!noBudget && <div className="border-t pt-2 space-y-1.5">
          <div className="flex items-center justify-between">
            <button type="button" onClick={() => setBudgetOpen(o => !o)} aria-expanded={budgetOpen}
              className="text-xs font-medium text-muted-foreground hover:text-foreground">
              {budgetOpen || editingBudget ? '▾' : '▸'} Budget devis{!budgetOpen && !editingBudget && branch.budget_ht ? ` · ${formatEur(branch.budget_ht)} HT` : ''}
            </button>
            {canEdit && !editingBudget && (
              <button type="button" onClick={() => { setBudgetOpen(true); setEditingBudget(true) }} className="text-xs text-muted-foreground hover:text-foreground">
                {branch.budget_ht ? 'Modifier' : '+ Ajouter'}
              </button>
            )}
          </div>
          {!budgetOpen && !editingBudget ? null : editingBudget ? (
            <form onSubmit={handleBudgetSubmit} className="flex gap-1.5">
              <Input type="number" min="0" step="0.01" placeholder="Budget HT (€)" value={budgetValue}
                onChange={(e) => setBudgetValue(e.target.value)} className="h-7 text-xs" autoFocus />
              <Button type="submit" size="sm" className="h-7 px-2 text-xs" disabled={isSavingBudget}>OK</Button>
              <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setEditingBudget(false)}>✕</Button>
            </form>
          ) : branch.budget_ht ? (
            <div className="space-y-1.5">
              <div className="flex gap-3 flex-wrap">
                <div>
                  <p className="text-[10px] text-muted-foreground">HT</p>
                  <p className="text-sm font-semibold">{formatEur(ht)}</p>
                </div>
                <div>
                  <p className="text-[10px] text-muted-foreground">TTC</p>
                  <p className="text-sm font-semibold text-muted-foreground">{formatEur(ht * 1.2)}</p>
                </div>
                {tauxEffectif !== null && (
                  <div>
                    <p className="text-[10px] text-muted-foreground">Taux effectif</p>
                    <p className={`text-sm font-semibold ${tauxEffectifBetter ? 'text-green-600 dark:text-green-400' : 'text-red-500'}`}>
                      {formatEur(tauxEffectif)}/h · {formatEur(tauxEffectif * HOURS_PER_DAY)}/j
                    </p>
                  </div>
                )}
              </div>
              {hasRenta && (
                <div className="space-y-0.5">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-muted-foreground">Rentabilité</span>
                    <span className={isOver ? 'text-red-500 font-medium' : 'text-green-600 dark:text-green-400 font-medium'}>
                      {isOver ? '−' : '+'}{formatEur(Math.abs(marge))} ({isOver ? '−' : '+'}{Math.abs(rentaPct)}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div className={`h-full rounded-full ${isOver ? 'bg-red-500' : 'bg-green-500'}`} style={{ width: `${barPct}%` }} />
                  </div>
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Aucun budget défini</p>
          )}
        </div>}

        <BranchHistory branchId={branch.id} />

        <div className="border-t pt-2 space-y-1.5">
          <button type="button" onClick={() => setFilesOpen(o => !o)} aria-expanded={filesOpen}
            className="block text-left text-xs font-medium text-muted-foreground hover:text-foreground">
            {filesOpen ? '▾' : '▸'} Fichiers · {files.length}
          </button>
          {filesOpen && <BranchFiles branchId={branch.id} files={files} names={names} />}
        </div>

        {/* Assignees */}
        {branch.branch_assignments.length > 0 ? (
          <ul className="space-y-0.5 text-xs text-muted-foreground">
            {branch.branch_assignments.map((a) => (
              <li key={a.user_id}>{[a.profiles?.first_name].filter(Boolean).join(' ') || a.profiles?.full_name || a.user_id}</li>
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
            {noBudget && activeEntry && activeEntry.user_id === currentUserId && (
              <EntryNote key={activeEntry.id} entryId={activeEntry.id} initial={(activeEntry as typeof activeEntry & { note?: string | null }).note ?? ''} />
            )}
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

        {/* Saisie manuelle + Terminer */}
        <div className="border-t pt-2 space-y-2">
          {showManual ? (
            <form onSubmit={handleManualSubmit} className="space-y-2">
              <div className="flex gap-2">
                <div className="flex-1">
                  <p className="text-[10px] text-muted-foreground mb-0.5">Heures</p>
                  <Input type="number" min="0" max="99" step="1" value={manualHours}
                    onChange={(e) => setManualHours(e.target.value)} className="h-7 text-xs" />
                </div>
                <div className="flex-1">
                  <p className="text-[10px] text-muted-foreground mb-0.5">Minutes</p>
                  <Input type="number" min="0" max="59" step="1" value={manualMinutes}
                    onChange={(e) => setManualMinutes(e.target.value)} className="h-7 text-xs" />
                </div>
                <div className="flex-1">
                  <p className="text-[10px] text-muted-foreground mb-0.5">Date</p>
                  <Input type="date" value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)} className="h-7 text-xs" />
                </div>
              </div>
              <div className="flex gap-1.5">
                <Button type="submit" size="sm" className="h-6 flex-1 text-xs" disabled={isSavingManual}>
                  {isSavingManual ? '…' : 'Ajouter'}
                </Button>
                <Button type="button" size="sm" variant="ghost" className="h-6 px-2 text-xs"
                  onClick={() => setShowManual(false)}>✕</Button>
              </div>
            </form>
          ) : (
            <div className="flex gap-1.5">
              <Button size="sm" variant="outline" className="h-6 flex-1 text-xs"
                onClick={() => setShowManual(true)}>
                + Temps manuel
              </Button>
              {canEdit && (
                <Button size="sm" variant="outline"
                  className={`h-6 flex-1 text-xs ${branch.status === 'completed' ? 'border-green-300 text-green-700 hover:bg-green-50 dark:border-green-700 dark:text-green-400' : 'border-green-300 text-green-700 hover:bg-green-50 dark:border-green-700 dark:text-green-400'}`}
                  onClick={handleToggleStatus} disabled={isTogglingStatus}>
                  {isTogglingStatus ? '…' : branch.status === 'completed' ? '↺ Réactiver' : '✓ Terminer'}
                </Button>
              )}
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
