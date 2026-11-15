'use client'

import { useMemo, useState, useTransition, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, Clock3, GripVertical, Pencil, Trash2 } from 'lucide-react'
import { deleteCalendarEntryAction, updateCalendarEntryAction } from '@/app/(app)/calendar/actions'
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

function addMonths(date: Date, months: number) {
  return new Date(date.getFullYear(), date.getMonth() + months, 1)
}

function monthStart(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1)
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

function localDateValue(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return year + '-' + month + '-' + day
}

function formatDuration(seconds: number) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  return hours > 0 ? hours + ' h ' + String(minutes).padStart(2, '0') : minutes + ' min'
}

export function ActivityCalendar({
  entries,
  currentUserId,
  allowTeamToggle = false,
  initialShowTeam = false,
}: ActivityCalendarProps) {
  const [weekStart, setWeekStart] = useState(() => new Date())
  const [calendarView, setCalendarView] = useState<'day' | 'week' | 'month' | 'quarter' | 'half-year' | 'year'>('week')
  const [showTeam, setShowTeam] = useState(initialShowTeam)
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null)
  const [editDate, setEditDate] = useState('')
  const [editStart, setEditStart] = useState('09:00')
  const [editEnd, setEditEnd] = useState('10:00')
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  const days = useMemo(() => {
    const firstDay = calendarView === 'day' ? weekStart : mondayOf(weekStart)
    return Array.from({ length: calendarView === 'day' ? 1 : 7 }, (_, index) => addDays(firstDay, index))
  }, [weekStart, calendarView])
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
  const selectedEntry = entries.find((entry) => entry.id === selectedEntryId && entry.user_id === currentUserId) ?? null

  function openEditor(entry: CalendarEntry) {
    const start = new Date(entry.started_at)
    const end = entry.ended_at ? new Date(entry.ended_at) : new Date()
    setSelectedEntryId(entry.id)
    setEditDate(localDateValue(start))
    setEditStart(formatTime(start))
    setEditEnd(formatTime(end))
    setError(null)
  }

  function submitManualEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selectedEntry) return
    const start = new Date(editDate + 'T' + editStart)
    const end = new Date(editDate + 'T' + editEnd)
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) {
      setError('L’heure de fin doit être après l’heure de début.')
      return
    }
    setError(null)
    startTransition(async () => {
      const result = await updateCalendarEntryAction(selectedEntry.id, start.toISOString(), end.toISOString())
      if ('error' in result) {
        setError(result.error.includes('time_overlap')
          ? 'Cette modification chevauche une autre activité.'
          : 'Impossible de modifier cette activité.')
        return
      }
      setSelectedEntryId(null)
      router.refresh()
    })
  }

  function deleteSelectedEntry() {
    if (!selectedEntry || !window.confirm('Supprimer définitivement cette activité ?')) return
    setError(null)
    startTransition(async () => {
      const result = await deleteCalendarEntryAction(selectedEntry.id)
      if ('error' in result) {
        setError('Impossible de supprimer cette activité.')
        return
      }
      setSelectedEntryId(null)
      router.refresh()
    })
  }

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
        <div className="flex flex-wrap items-center gap-2">
          {allowTeamToggle && (
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={showTeam} onChange={(event) => setShowTeam(event.target.checked)} />
              Afficher les autres membres du projet
            </label>
          )}
          <div className="flex flex-wrap rounded-md border p-1">
            {([
              ['day', 'Jour'],
              ['week', 'Semaine'],
              ['month', 'Mois'],
              ['quarter', '3 mois'],
              ['half-year', '6 mois'],
              ['year', 'Année'],
            ] as const).map(([value, label]) => (
              <Button key={value} type="button" size="sm" variant={calendarView === value ? 'secondary' : 'ghost'} onClick={() => setCalendarView(value)}>
                {label}
              </Button>
            ))}
          </div>
          <Button variant="outline" size="icon" aria-label="Période précédente" onClick={() => setWeekStart((date) => calendarView === 'day' ? addDays(date, -1) : calendarView === 'week' ? addDays(date, -7) : addMonths(date, calendarView === 'month' ? -1 : calendarView === 'quarter' ? -3 : calendarView === 'half-year' ? -6 : -12))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="sm" onClick={() => setWeekStart(new Date())}>{"Aujourd'hui"}</Button>
          <Button variant="outline" size="icon" aria-label="Période suivante" onClick={() => setWeekStart((date) => calendarView === 'day' ? addDays(date, 1) : calendarView === 'week' ? addDays(date, 7) : addMonths(date, calendarView === 'month' ? 1 : calendarView === 'quarter' ? 3 : calendarView === 'half-year' ? 6 : 12))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {selectedEntry && (
        <form onSubmit={submitManualEdit} className="flex flex-wrap items-end gap-3 rounded-lg border bg-muted/20 p-3">
          <div className="mr-auto min-w-32">
            <p className="text-sm font-semibold">{selectedEntry.branch_name}</p>
            <p className="text-xs text-muted-foreground">{selectedEntry.project_name}</p>
          </div>
          <label className="grid gap-1 text-xs text-muted-foreground">
            Date
            <input className="h-9 rounded-md border bg-background px-2 text-sm text-foreground" type="date" value={editDate} onChange={(event) => setEditDate(event.target.value)} required />
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            Début
            <input className="h-9 rounded-md border bg-background px-2 text-sm text-foreground" type="time" value={editStart} onChange={(event) => setEditStart(event.target.value)} required />
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            Fin
            <input className="h-9 rounded-md border bg-background px-2 text-sm text-foreground" type="time" value={editEnd} onChange={(event) => setEditEnd(event.target.value)} required />
          </label>
          <Button type="submit" size="sm" disabled={pending}>Enregistrer</Button>
          <Button type="button" size="sm" variant="outline" onClick={deleteSelectedEntry} disabled={pending}>
            <Trash2 className="h-3.5 w-3.5" /> Supprimer
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setSelectedEntryId(null)}>Annuler</Button>
        </form>
      )}

      {error && <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}

      {(calendarView === 'month' || calendarView === 'quarter' || calendarView === 'half-year' || calendarView === 'year') && (() => {
        const monthCount = calendarView === 'month' ? 1 : calendarView === 'quarter' ? 3 : calendarView === 'half-year' ? 6 : 12
        const firstMonth = calendarView === 'month' ? monthStart(weekStart) : addMonths(monthStart(weekStart), -Math.floor((monthCount - 1) / 2))
        const monthDates = Array.from({ length: monthCount }, (_, index) => addMonths(firstMonth, index))
        return (
          <div className={`grid gap-4 ${monthCount === 1 ? 'grid-cols-1' : monthCount <= 3 ? 'md:grid-cols-3' : monthCount <= 6 ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'}`}>
            {monthDates.map((month) => {
              const offset = (month.getDay() + 6) % 7
              const totalDays = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
              const cells = Array.from({ length: offset + totalDays }, (_, index) => index < offset ? null : index - offset + 1)
              return (
                <div key={month.toISOString()} className="min-w-0 rounded-lg border bg-card p-3">
                  <h3 className="mb-3 text-sm font-semibold capitalize">{month.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</h3>
                  <div className="grid grid-cols-7 gap-1 text-center">
                    {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((label, index) => <span key={label + index} className="pb-1 text-[10px] font-medium text-muted-foreground">{label}</span>)}
                    {cells.map((dayNumber, index) => {
                      if (dayNumber === null) return <span key={'empty-' + index} />
                      const date = new Date(month.getFullYear(), month.getMonth(), dayNumber)
                      const dayEntries = visibleEntries.filter((entry) => dayKey(new Date(entry.started_at)) === dayKey(date))
                      const seconds = dayEntries.reduce((sum, entry) => {
                        const start = new Date(entry.started_at).getTime()
                        const end = entry.ended_at ? new Date(entry.ended_at).getTime() : Date.now()
                        return sum + Math.max(0, Math.floor((end - start) / 1000))
                      }, 0)
                      const isToday = dayKey(date) === dayKey(new Date())
                      return (
                        <button key={dayNumber} type="button" onClick={() => { setWeekStart(date); setCalendarView('day') }} className={`flex min-h-10 flex-col items-center justify-center rounded-md text-xs transition-colors hover:bg-accent ${isToday ? 'bg-primary/10 font-bold text-primary' : ''} ${dayEntries.length ? 'bg-muted/60' : ''}`} title={dayEntries.length ? dayEntries.length + ' activité(s) · ' + formatDuration(seconds) : 'Aucune activité'}>
                          <span>{dayNumber}</span>
                          {dayEntries.length > 0 && <span className="mt-0.5 text-[9px] font-medium text-muted-foreground">{formatDuration(seconds)}</span>}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        )
      })()}

      {(calendarView === 'day' || calendarView === 'week') && (
      <div className="overflow-x-auto rounded-lg border bg-card">
        <div className="min-w-[900px]">
          <div className={`grid ${calendarView === 'day' ? 'grid-cols-[58px_minmax(0,1fr)]' : 'grid-cols-[58px_repeat(7,minmax(0,1fr))]'} border-b bg-muted/30">
            <div />
            {days.map((day) => (
              <div key={dayKey(day)} className="border-l px-2 py-3 text-center">
                <div className="text-xs text-muted-foreground">{day.toLocaleDateString('fr-FR', { weekday: 'short' })}</div>
                <div className="text-sm font-semibold">{day.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}</div>
              </div>
            ))}
          </div>

          <div className={`grid ${calendarView === 'day' ? 'grid-cols-[58px_minmax(0,1fr)]' : 'grid-cols-[58px_repeat(7,minmax(0,1fr))]'}">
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
                  const duration = Math.max(0, Math.floor((end.getTime() - start.getTime()) / 1000))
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
                      <div className="truncate font-medium opacity-80">{formatDuration(duration)}</div>
                      {own && (
                        <>
                          <button
                            type="button"
                            aria-label="Modifier précisément cette activité"
                            className="absolute right-1 top-1 rounded bg-background/80 p-0.5 opacity-0 hover:opacity-100 group-hover:opacity-100"
                            onPointerDown={(event) => event.stopPropagation()}
                            onClick={(event) => { event.stopPropagation(); openEditor(entry) }}
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            aria-label="Ajuster la durée"
                            className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize bg-primary/20 opacity-0 group-hover:opacity-100"
                            onPointerDown={(event) => beginEdit(event, entry, day, 'resize')}
                          />
                        </>
                      )}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
      )}
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Clock3 className="h-3.5 w-3.5" />
        Les blocs gris sont les activités des autres membres. Seules tes propres activités sont modifiables.
        {pending && <span className="font-medium text-foreground">Enregistrement…</span>}
      </div>
    </section>
  )
}
