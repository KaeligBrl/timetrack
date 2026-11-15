'use client'

import { useEffect, useRef, useState } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'
import { getActiveTimer } from '@/lib/timer'
import { formatSeconds } from '@/lib/utils'
import type { TimeEntry } from '@/types/database'

interface ActiveTimerBadgeProps {
  /** Pre-fetched on the server to avoid a first-render flash. */
  initialEntry: TimeEntry | null
  /** Authenticated user id — used for the Realtime channel filter. */
  userId: string
}

/**
 * Client component — displays the currently active timer in the sidebar.
 * Primary path: Supabase Realtime `postgres_changes` on `time_entries`.
 * Fallback: polls `getActiveTimer` every 5 s when the Realtime channel is CLOSED.
 *
 * Shows "⏱ HH:MM:SS" when a timer is active, nothing when idle.
 */
export function ActiveTimerBadge({ initialEntry, userId }: ActiveTimerBadgeProps) {
  const [entry, setEntry] = useState<TimeEntry | null>(initialEntry)
  const [elapsed, setElapsed] = useState<number>(() => {
    if (!initialEntry) return 0
    return Math.floor(
      (Date.now() - new Date(initialEntry.started_at).getTime()) / 1000,
    )
  })

  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  // Sync state when the initialEntry prop changes (I4B)
  useEffect(() => {
    setEntry(initialEntry ?? null)
  }, [initialEntry])

  // Tick the elapsed counter every second while a timer is active
  useEffect(() => {
    if (tickRef.current) {
      clearInterval(tickRef.current)
      tickRef.current = null
    }
    if (!entry) {
      setElapsed(0)
      return
    }
    const startMs = new Date(entry.started_at).getTime()
    setElapsed(Math.floor((Date.now() - startMs) / 1000))
    tickRef.current = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startMs) / 1000))
    }, 1000)
    return () => {
      if (tickRef.current) {
        clearInterval(tickRef.current)
        tickRef.current = null
      }
    }
  }, [entry])

  // Subscribe to Realtime; fall back to polling on CLOSED
  useEffect(() => {
    if (!userId) return

    const supabase = createBrowserClient()

    const channel = supabase
      .channel('timer:' + userId)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'time_entries',
          filter: 'user_id=eq.' + userId,
        },
        async () => {
          const active = await getActiveTimer(supabase)
          setEntry(active)
        },
      )
      .subscribe((status) => {
        if (status !== 'SUBSCRIBED') {
          // Realtime unavailable or degraded — fall back to polling every 5 s (S2)
          if (!pollRef.current) {
            pollRef.current = setInterval(async () => {
              const active = await getActiveTimer(supabase)
              setEntry(active)
            }, 5000)
          }
        } else {
          // Realtime recovered — stop polling
          if (pollRef.current) {
            clearInterval(pollRef.current)
            pollRef.current = null
          }
        }
      })

    return () => {
      void supabase.removeChannel(channel)
      if (pollRef.current) {
        clearInterval(pollRef.current)
        pollRef.current = null
      }
    }
  }, [userId])

  if (!entry) return null

  return (
    <span className="flex items-center gap-1 px-3 py-1 font-mono text-xs text-primary">
      ⏱ {formatSeconds(elapsed)} ●
    </span>
  )
}
