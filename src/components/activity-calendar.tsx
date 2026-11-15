'use client'

import { useMemo, useState, useTransition, type PointerEvent as ReactPointerEvent } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, Clock3, GripVertical } from 'lucide-react'
import { updateCalendarEntryAction } from '@/app/(app)/calendar/actions'
import type { CalendarEntry } from '@/lib/calendar'
import { Button } from '@/components/ui/button'

interface ActivityCalendarProps {
  entries: CalendarEntry[]
  currentUserId: string
  allowTeamToggle?: boolean
  initialShowTeam?: boolean
}

const HOUR_HEIGHT = 52
const DAY_HEIGHT = HOUR_HEIGHT * 24
const SNAP_MINUTES = 15

function mondayOf(date: Date) {
  const result = new Date(date)
  result.setHours(0, 0, 0, 0)
  result.setDate(result.getDate() - ((result.getDay() + 6) % 7))
  return result
}

function addDays(date: Date, days: number) {
  const result = new Date(date)
  result.setDate(result.getDate() + days)
  return result
}

function dayKey(date: Date) {
  return date.getFullYear() + '-' + date.getMonth() + '-' + date.getDate()
}

function minutesOf(date: Date) {
  return date.getHours() * 60 + date.getMinutes()
}

function snap(value: number) {
  return Math.round(value / SNAP_MINUTES) * SNAP_MINUTES
}

function formatTime(date: Date) {
  return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
}

export function ActivityCalendar({
  entries,
  currentUserId,
  allowTeamToggle = false,
  initialShowTeam = false,
}: ActivityCalendarProps) {
  const [weekStart, setWeekStart] = useState(() => mondayOf(new Date()))
  const [showTeam, setShowTeam] = useState(initialShowTeam)
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  const days = useMemo(() => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)), [weekStart])
  const visibleEntries = useMemo(
    () => entries.filter((entry) => showTeam || entry.user_id === currentUserId),
    [entries, showTeam, currentUserId],
  )
  const grouped = useMemo(() => {
    const result = new Map<string, CalendarEntry[]>()
    for (const day of days) result.set(dayKey(day), [])
    for (const entry of visibleEntries) {
      const start = new Date(entry.started_at)
      const key = dayKey(start)
      if (result.has(key)) result.get(key)!.push(entry)
    }
    return result
  }, [days, visibleEntries])

  function saveEntry(entry: CalendarEntry, startMinutes: number, endMinutes: number, day: Date) {
    const start = new Date(day)
    start.setMinutes(startMinutes, 0, 0)
    const end = new Date(day)
    end.setMinutes(endMinutes, 0, 0)
    setError(null)
    startTransition(async () => {
      const result = await updateCalendarEntryAction(entry.id, start.toISOString(), end.toISOString())
      if ('error' in result) {
        setError(result.error.includes('time_overlap')
          ? 'Cette modification chevauche une autre activité.'
          : 'Impossible de modifier cette activité.')
        return
      }
      router.refresh()
    })
  }

  function beginEdit(event: ReactPointerEvent<HTMLDivElement>, entry: CalendarEntry, day: Date, mode: 'move' | 'resize') {
    if (entry.user_id !== currentUserId || pending) return
    event.preventDefault()
    event.stopPropagation()

    const originalStart = new Date(entry.started_at)
    const originalEnd = entry.ended_at ? new Date(entry.ended_at) : new Date()
    const startMinute = minutesOf(originalStart)
    const endMinute = Math.max(startMinute + SNAP_MINUTES, minutesOf(originalEnd))
    const initialY = event.clientY
    let delta = 0

    const onMove = (pointerEvent: PointerEvent) => {
      delta = snap((pointerEvent.clientY - initialY) / HOUR_HEIGHT * 60)
      const nextStart = mode === 'move' ? Math.max(0, Math.min(1439, startMinute + delta)) : startMinute
      const nextEnd = mode === 'move'
        ? Math.max(nextStart + SNAP_MINUTES, Math.min(1440, endMinute + delta))
        : Math.max(startMinute + SNAP_MINUTES, Math.min(1440, endMinute + delta))
      const block = document.querySelector('[data-editing="' + entry.id + '"]') as HTMLElement | null
      if (block) {
        block.style.top = (nextStart / 60 * HOUR_HEIGHT) + 'px'
        block.style.height = ((nextEnd - nextStart) / 60 * HOUR_HEIGHT) + 'px'
      }
    }

    const onUp = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      const nextStart = mode === 'move' ? Math.max(0, Math.min(1439, startMinute + delta)) : startMinute
      const nextEnd = mode === 'move'
        ? Math.max(nextStart + SNAP_MINUTES, Math.min(1440, endMinute + delta))
        : Math.max(startMinute + SNAP_MINUTES, Math.min(1440, endMinute + delta))
      if (nextStart !== startMinute || nextEnd !== endMinute) saveEntry(entry, nextStart, nextEnd, day)
    }

    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp, { once: true })
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Calendrier</h2>
          <p className="text-xs text-muted-foreground">Déplacez une activité pour changer ses horaires, tirez son bord inférieur pour ajuster sa durée.</p>
        </div>
        <div className="flex items-center gap-2">
          {allowTeamToggle && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={showTeam} onChange={(event) => setShowTeam(event.target.checked)} />
              Toute l'équipe
            </label>
          )}
          <Button variant="outline" size="icon" aria-label="Semaine précédente" onClick={() => setWeekStart((date) => addDays(date, -7))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setWeekStart(mondayOf(new Date()))}>Aujourd'hui</Button>
          <Button variant="outline" size="icon" aria-label="Semaine suivante" onClick={() => setWeekStart((date) => addDays(date, 7))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

      <div className="overflow-x-auto rounded-lg border bg-card">
        <div className="min-w-[900px]">
          <div className="grid grid-cols-[58px_repeat(7,minmax(0,1fr))] border-b bg-muted/30">
            <div />
            {days.map((day) => (
              <div key={dayKey(day)} className="border-l px-2 py-3 text-center">
                <div className="text-xs text-muted-foreground">{day.toLocaleDateString('fr-FR', { weekday: 'short' })}</div>
                <div className="text-sm font-semibold">{day.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-[58px_repeat(7,minmax(0,1fr))]">
            <div className="relative" style={{ height: DAY_HEIGHT }}>
              {Array.from({ length: 24 }, (_, hour) => (
                <div key={hour} className="absolute right-2 -translate-y-1/2 text-[10px] text-muted-foreground" style={{ top: hour * HOUR_HEIGHT }}>
                  {String(hour).padStart(2, '0')}:00
                </div>
              ))}
            </div>

            {days.map((day) => (
              <div key={dayKey(day)} className="relative border-l" style={{ height: DAY_HEIGHT }}>
                {Array.from({ length: 24 }, (_, hour) => (
                  <div key={hour} className="absolute inset-x-0 border-t border-dashed border-muted" style={{ top: hour * HOUR_HEIGHT }} />
                ))}
                {(grouped.get(dayKey(day)) ?? []).map((entry) => {
                  const start = new Date(entry.started_at)
                  const end = entry.ended_at ? new Date(entry.ended_at) : new Date()
                  const startMinute = minutesOf(start)
                  const endMinute = Math.max(startMinute + 15, Math.min(1440, minutesOf(end)))
                  const own = entry.user_id === currentUserId
                  const top = startMinute / 60 * HOUR_HEIGHT
                  const height = Math.max(22, (endMinute - startMinute) / 60 * HOUR_HEIGHT)
                  return (
                    <div
                      key={entry.id}
                      data-editing={entry.id}
                      className={`group absolute z-10 overflow-hidden rounded-md border px-1.5 py-1 text-left text-[10px] shadow-sm ${own ? 'cursor-grab border-primary/40 bg-primary/15 text-foreground active:cursor-grabbing' : 'border-slate-300 bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}
                      style={{ top, height, left: '3px', right: '3px', touchAction: 'none' }}
                      onPointerDown={(event) => beginEdit(event, entry, day, 'move')}
                      title={own ? 'Glisser pour déplacer' : entry.user_name}
                    >
                      <div className="flex items-center gap-1 truncate font-semibold">
                        <GripVertical className="h-3 w-3 shrink-0 opacity-50" />
                        {entry.branch_name}
                      </div>
                      <div className="truncate opacity-80">{entry.project_name}</div>
                      {showTeam && <div className="truncate opacity-70">{entry.user_name}</div>}
                      <div className="truncate font-mono opacity-80">
                        {formatTime(start)} – {entry.ended_at ? formatTime(end) : 'En cours'}
                      </div>
                      {own && (
                        <button
                          type="button"
                          aria-label="Ajuster la durée"
                          className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize bg-primary/20 opacity-0 group-hover:opacity-100"
                          onPointerDown={(event) => beginEdit(event, entry, day, 'resize')}
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Clock3 className="h-3.5 w-3.5" />
        Les blocs gris sont les activités des autres membres. Seules tes propres activités sont modifiables.
        {pending && <span className="font-medium text-foreground">Enregistrement…</span>}
      </div>
    </section>
  )
}
