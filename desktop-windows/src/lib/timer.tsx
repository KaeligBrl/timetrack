import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import * as api from './api'
import type { ActiveTimer } from './types'

interface PausedState {
  branchId: string
  branchName: string
  projectName: string
  accumulated: number
}

interface TimerContextValue {
  active: ActiveTimer | null
  paused: PausedState | null
  elapsed: number
  busyBranchId: string | null
  error: string | null
  version: number
  start: (branchId: string) => Promise<void>
  pause: () => Promise<void>
  resume: () => Promise<void>
  stop: () => Promise<void>
  refresh: () => Promise<void>
  bump: () => void
}

const TimerContext = createContext<TimerContextValue | null>(null)

const PAUSE_KEY = 'tt_paused_timer'
const ACC_KEY = 'tt_timer_accumulated'

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown) {
  try {
    if (value == null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch { /* stockage indisponible */ }
}

function parseDayEnd(dayEnd: string, ref: Date): Date | null {
  const [h, m] = dayEnd.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null
  return new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), h, m, 0, 0)
}

export function TimerProvider({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<ActiveTimer | null>(null)
  const [paused, setPaused] = useState<PausedState | null>(() => readJson<PausedState>(PAUSE_KEY))
  const [elapsed, setElapsed] = useState(0)
  const [busyBranchId, setBusyBranchId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const activeIdRef = useRef<string | null>(null)

  const bump = useCallback(() => setVersion(v => v + 1), [])

  const refresh = useCallback(async () => {
    let entry: ActiveTimer | null = null
    try {
      entry = await api.getActiveTimer()
    } catch {
      return
    }
    if (entry) {
      const prefs = await api.getPreferences()
      const start = new Date(entry.started_at)
      const end = parseDayEnd(prefs.day_end, start)
      if (end && end > start && end < new Date()) {
        try {
          await api.updateTimeEntryRange(entry.id, start, end)
          entry = null
        } catch { /* on garde le timer tel quel */ }
      }
    }
    const changed = (entry?.id ?? null) !== activeIdRef.current
    if (!changed) return
    activeIdRef.current = entry?.id ?? null
    setActive(entry)
    if (!entry) writeJson(ACC_KEY, null)
    bump()
  }, [bump])

  useEffect(() => {
    refresh()
    const id = setInterval(refresh, 5000)
    return () => clearInterval(id)
  }, [refresh])

  useEffect(() => {
    if (!active) {
      setElapsed(paused?.accumulated ?? 0)
      return
    }
    const acc = readJson<{ branchId: string; accumulated: number }>(ACC_KEY)
    const base = acc && acc.branchId === active.branch_id ? acc.accumulated : 0
    const start = new Date(active.started_at).getTime()
    const tick = () => setElapsed(base + Math.floor((Date.now() - start) / 1000))
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
  }, [active, paused])

  const start = useCallback(async (branchId: string) => {
    setBusyBranchId(branchId)
    setError(null)
    try {
      await api.startTimer(branchId)
      writeJson(ACC_KEY, null)
      writeJson(PAUSE_KEY, null)
      setPaused(null)
      await refresh()
    } catch {
      setError('Impossible de démarrer le timer')
    } finally {
      setBusyBranchId(null)
    }
  }, [refresh])

  const pause = useCallback(async () => {
    if (!active) return
    setError(null)
    try {
      await api.stopTimer()
      const state: PausedState = { branchId: active.branch_id, branchName: active.branch_name, projectName: active.project_name, accumulated: elapsed }
      writeJson(PAUSE_KEY, state)
      writeJson(ACC_KEY, null)
      setPaused(state)
      await refresh()
    } catch {
      setError('Impossible de mettre en pause')
    }
  }, [active, elapsed, refresh])

  const resume = useCallback(async () => {
    if (!paused) return
    setBusyBranchId(paused.branchId)
    setError(null)
    try {
      await api.startTimer(paused.branchId)
      writeJson(ACC_KEY, { branchId: paused.branchId, accumulated: paused.accumulated })
      writeJson(PAUSE_KEY, null)
      setPaused(null)
      await refresh()
    } catch {
      setError('Impossible de reprendre le timer')
    } finally {
      setBusyBranchId(null)
    }
  }, [paused, refresh])

  const stop = useCallback(async () => {
    setError(null)
    try {
      if (active) await api.stopTimer()
      writeJson(PAUSE_KEY, null)
      writeJson(ACC_KEY, null)
      setPaused(null)
      await refresh()
    } catch {
      setError("Impossible d'arrêter le timer")
    }
  }, [active, refresh])

  return (
    <TimerContext.Provider value={{ active, paused, elapsed, busyBranchId, error, version, start, pause, resume, stop, refresh, bump }}>
      {children}
    </TimerContext.Provider>
  )
}

export function useTimer(): TimerContextValue {
  const ctx = useContext(TimerContext)
  if (!ctx) throw new Error('useTimer doit être utilisé dans TimerProvider')
  return ctx
}
