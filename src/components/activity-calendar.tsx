'use client'

import { useEffect, useMemo, useState, useTransition, type FormEvent, type PointerEvent as ReactPointerEvent } from 'react'
import { useRouter } from 'next/navigation'
import { ChevronLeft, ChevronRight, Clock3, GripVertical, Pencil, Trash2 } from 'lucide-react'
import { deleteCalendarEntryAction, updateCalendarEntryAction } from '@/app/(app)/calendar/actions'
import type { CalendarEntry } from '@/lib/calendar'
import { Button } from '@/components/ui/button'
import { groupEntriesByDayNote, noteKey } from '@/lib/entry-groups'
import { formatSeconds } from '@/lib/utils'

interface ActivityCalendarProps {
  entries: CalendarEntry[]
  currentUserId: string
  allowTeamToggle?: boolean
  initialShowTeam?: boolean
}

const HOUR_HEIGHT = 52
const DEFAULT_START_HOUR = 8.5
const DEFAULT_END_HOUR = 17
const SNAP_MINUTES = 15

function startOfWeek(date: Date, startDay: number) {
  const result = new Date(date)
  result.setHours(0, 0, 0, 0)
  result.setDate(result.getDate() - ((result.getDay() - startDay + 7) % 7))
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

function monthStart(date: Date, view: 'month' | 'quarter' | 'half-year' | 'year') {
  if (view === 'quarter') return new Date(date.getFullYear(), Math.floor(date.getMonth() / 3) * 3, 1)
  if (view === 'half-year') return new Date(date.getFullYear(), Math.floor(date.getMonth() / 6) * 6, 1)
  if (view === 'year') return new Date(date.getFullYear(), 0, 1)
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

function dayKey(date: Date) {
  return date.getFullYear() + '-' + date.getMonth() + '-' + date.getDate()
}

function minutesOf(date: Date) {
  return date.getHours() * 60 + date.getMinutes()
}

interface MergedEntry {
  id: string
  branch_id: string
  branch_name: string
  project_id: string
  project_name: string
  user_id: string
  user_name: string
  user_color: string | null
  started_at: string
  ended_at: string | null
  total_duration: number
  count: number
  note: string | null
}

function mergeConsecutiveEntries(entries: CalendarEntry[]): MergedEntry[] {
  const GAP_MINUTES = 10
  const sorted = [...entries].sort(
    (a, b) => new Date(a.started_at).getTime() - new Date(b.started_at).getTime(),
  )
  const merged: MergedEntry[] = []
  for (const entry of sorted) {
    const entryStart = new Date(entry.started_at)
    const last = merged[merged.length - 1]
    if (last && last.branch_id === entry.branch_id && noteKey(last.note) === noteKey(entry.note)) {
      const lastEnd = last.ended_at ? new Date(last.ended_at) : new Date()
      const gapMinutes = (entryStart.getTime() - lastEnd.getTime()) / 60000
      if (gapMinutes <= GAP_MINUTES) {
        last.ended_at = entry.ended_at
        last.total_duration += entry.duration_seconds ?? 0
        last.count++
        continue
      }
    }
    merged.push({
      id: entry.id,
      branch_id: entry.branch_id,
      branch_name: entry.branch_name,
      project_id: entry.project_id,
      project_name: entry.project_name,
      user_id: entry.user_id,
      user_name: entry.user_name,
      user_color: entry.user_color,
      started_at: entry.started_at,
      ended_at: entry.ended_at,
      total_duration: entry.duration_seconds ?? 0,
      count: 1,
      note: entry.note?.trim() || null,
    })
  }
  return merged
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

export function ActivityCalendar({
  entries,
  currentUserId,
  allowTeamToggle = false,
  initialShowTeam = false,
}: ActivityCalendarProps) {
  const [weekStart, setWeekStart] = useState(() => new Date())
  const [calendarView, setCalendarView] = useState<'day' | 'week' | 'month' | 'quarter' | 'half-year' | 'year'>('week')
  const [weekStartDay, setWeekStartDay] = useState(1)
  const [weekEndDay, setWeekEndDay] = useState(5)
  const [dayStartHour, setDayStartHour] = useState(DEFAULT_START_HOUR)
  const [dayEndHour, setDayEndHour] = useState(DEFAULT_END_HOUR)
  const [showTeam, setShowTeam] = useState(initialShowTeam)
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null)
  const [editDate, setEditDate] = useState('')
  const [editStart, setEditStart] = useState('09:00')
  const [editEnd, setEditEnd] = useState('10:00')
  const [pending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  useEffect(() => {
    function applyPreferences() {
      const dayIndexes: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 }
      const savedStart = localStorage.getItem('timetrack-week-start')
      const savedEnd = localStorage.getItem('timetrack-week-end')
      const savedDayStart = localStorage.getItem('timetrack-day-start')
      const savedDayEnd = localStorage.getItem('timetrack-day-end')
      const startDay = savedStart && dayIndexes[savedStart] !== undefined ? dayIndexes[savedStart] : 1
      const endDay = savedEnd && dayIndexes[savedEnd] !== undefined ? dayIndexes[savedEnd] : 5
      const parseHour = (value: string | null, fallback: number) => {
        if (!value || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return fallback
        const [hour, minute] = value.split(':').map(Number)
        return hour + minute / 60
      }
      setWeekStartDay(startDay)
      setWeekEndDay(endDay)
      setDayStartHour(parseHour(savedDayStart, DEFAULT_START_HOUR))
      setDayEndHour(parseHour(savedDayEnd, DEFAULT_END_HOUR))
    }

    applyPreferences()
    setWeekStart(new Date())

    // Re-applique dès que PreferencesSyncer a fini de charger depuis Supabase
    window.addEventListener('timetrack-preferences-synced', applyPreferences)
    return () => window.removeEventListener('timetrack-preferences-synced', applyPreferences)
  }, [])

  const visibleEntries = useMemo(
    () => entries.filter((entry) => showTeam || entry.user_id === currentUserId),
    [entries, showTeam, currentUserId],
  )

  const daysCount = ((weekEndDay - weekStartDay + 7) % 7) + 1
  const days = useMemo(() => {
    const firstDay = calendarView === 'day'
      ? new Date(weekStart)
      : startOfWeek(weekStart, weekStartDay)
    if (calendarView === 'day') return [firstDay]

    const configuredDays = Array.from({ length: daysCount }, (_, index) => addDays(firstDay, index))
    const weekendDays = Array.from({ length: 7 }, (_, index) => addDays(firstDay, index))
      .filter((day) => day.getDay() === 0 || day.getDay() === 6)
      .filter((day) => {
        const dayStart = new Date(day)
        dayStart.setHours(0, 0, 0, 0)
        const dayEnd = addDays(dayStart, 1)
        return visibleEntries.some((entry) => {
          const entryStart = new Date(entry.started_at)
          const entryEnd = entry.ended_at ? new Date(entry.ended_at) : new Date()
          return entryStart < dayEnd && entryEnd > dayStart
        })
      })

    return [...configuredDays, ...weekendDays]
      .filter((day, index, allDays) => allDays.findIndex((candidate) => dayKey(candidate) === dayKey(day)) === index)
      .sort((a, b) => a.getTime() - b.getTime())
  }, [weekStart, weekStartDay, daysCount, visibleEntries, calendarView])
  const startMinuteOfDay = Math.round(dayStartHour * 60)
  const endMinuteOfDay = Math.round(dayEndHour * 60)
  const visibleDayHeight = ((endMinuteOfDay - startMinuteOfDay) / 60) * HOUR_HEIGHT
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
        block.style.top = ((nextStart - startMinuteOfDay) / 60 * HOUR_HEIGHT) + 'px'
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
              Afficher les autres membres du client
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
        const firstMonth = monthStart(weekStart, calendarView)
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
                        const started = new Date(entry.started_at).getTime()
                        const ended = entry.ended_at ? new Date(entry.ended_at).getTime() : Date.now()
                        return sum + Math.max(0, Math.floor((ended - started) / 1000))
                      }, 0)
                      const isToday = dayKey(date) === dayKey(new Date())
                      return (
                        <button key={dayNumber} type="button" onClick={() => { setWeekStart(date); setCalendarView('day') }} className={`flex min-h-10 flex-col items-center justify-center rounded-md text-xs transition-colors hover:bg-accent ${isToday ? 'bg-primary/10 font-bold text-primary' : ''} ${dayEntries.length ? 'bg-muted/60' : ''}`} title={dayEntries.length ? dayEntries.length + ' activité(s) · ' + formatSeconds(seconds) : 'Aucune activité'}>
                          <span>{dayNumber}</span>
                          {dayEntries.length > 0 && <span className="mt-0.5 text-[9px] font-medium text-muted-foreground">{formatSeconds(seconds)}</span>}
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
        <div style={{ minWidth: 58 + days.length * 120 }}>
          <div
            className="grid border-b bg-muted/30"
            style={{ gridTemplateColumns: `58px repeat(${days.length}, minmax(0, 1fr))` }}
          >
            <div />
            {days.map((day) => (
              <div key={dayKey(day)} className="border-l px-2 py-3 text-center">
                <div className="text-xs text-muted-foreground">{day.toLocaleDateString('fr-FR', { weekday: 'short' })}</div>
                <div className="text-sm font-semibold">{day.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}</div>
              </div>
            ))}
          </div>

          <div
            className="grid"
            style={{ gridTemplateColumns: `58px repeat(${days.length}, minmax(0, 1fr))` }}
          >
            <div className="relative" style={{ height: visibleDayHeight }}>
              {/* Heure de début exacte */}
              <div className="absolute right-2 text-[10px] font-medium text-primary" style={{ top: 0 }}>
                {String(Math.floor(dayStartHour)).padStart(2, '0')}:{String(Math.round((dayStartHour % 1) * 60)).padStart(2, '0')}
              </div>
              {/* Heures entières intermédiaires */}
              {Array.from({ length: Math.ceil(dayEndHour) - Math.floor(dayStartHour) }, (_, index) => {
                const hour = Math.floor(dayStartHour) + index + 1
                const top = (hour - dayStartHour) * HOUR_HEIGHT
                if (top < 8 || top > visibleDayHeight - 8) return null
                return (
                  <div key={hour} className="absolute right-2 -translate-y-1/2 text-[10px] text-muted-foreground" style={{ top }}>
                    {String(hour).padStart(2, '0')}:00
                  </div>
                )
              })}
              {/* Heure de fin exacte */}
              <div className="absolute right-2 text-[10px] font-medium text-primary" style={{ top: visibleDayHeight }}>
                {String(Math.floor(dayEndHour)).padStart(2, '0')}:{String(Math.round((dayEndHour % 1) * 60)).padStart(2, '0')}
              </div>
            </div>

            {days.map((day) => (
              <div key={dayKey(day)} className="relative border-l" style={{ height: visibleDayHeight }}>
                {Array.from({ length: Math.ceil(dayEndHour) - Math.floor(dayStartHour) }, (_, index) => {
                  const hour = Math.floor(dayStartHour) + index + 1
                  const top = (hour - dayStartHour) * HOUR_HEIGHT
                  if (top <= 0 || top >= visibleDayHeight) return null
                  return <div key={hour} className="absolute inset-x-0 border-t border-dashed border-muted" style={{ top }} />
                })}
                {(() => {
                  // Cumul du jour par projet + « Sur quoi tu travailles ? » (affiché si le même texte revient)
                  const dayEntries = grouped.get(dayKey(day)) ?? []
                  const cumul = new Map<string, { total: number; count: number }>()
                  for (const g of groupEntriesByDayNote(dayEntries.map((e) => ({ ...e, branch_id: `${e.branch_id}|${e.user_id}` })))) cumul.set(g.key.split('::')[0] + '::' + noteKey(g.note), { total: g.total_seconds, count: g.entries.length })
                  return mergeConsecutiveEntries(dayEntries).map((block) => {
                  const dayCumul = cumul.get(`${block.branch_id}|${block.user_id}::${noteKey(block.note)}`)
                  const showCumul = !!dayCumul && dayCumul.count > block.count
                  const start = new Date(block.started_at)
                  const end = block.ended_at ? new Date(block.ended_at) : new Date()
                  const startMinute = minutesOf(start)
                  const endMinute = Math.max(startMinute + 15, Math.min(1440, minutesOf(end)))
                  const own = block.user_id === currentUserId
                  const clippedStart = Math.max(startMinute, startMinuteOfDay)
                  const clippedEnd = Math.min(endMinute, endMinuteOfDay)
                  if (clippedEnd <= clippedStart) return null
                  const top = ((clippedStart - startMinuteOfDay) / 60) * HOUR_HEIGHT
                  const height = Math.max(22, ((clippedEnd - clippedStart) / 60) * HOUR_HEIGHT)
                  const isMerged = block.count > 1
                  const originalEntry = entries.find((e) => e.id === block.id) ?? null
                  return (
                    <div
                      key={block.id}
                      data-editing={selectedEntryId === block.id ? block.id : undefined}
                      className={`group absolute z-10 overflow-hidden rounded-md border px-1.5 py-1 text-left text-[10px] shadow-sm ${own ? 'cursor-pointer border-primary/40 bg-primary/15 text-foreground hover:brightness-95' : 'border-slate-300 bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}
                      style={{ top, height, left: '3px', right: '3px' }}
                      title={[isMerged ? `${block.count} sessions · ${block.branch_name}` : block.branch_name, block.note, showCumul ? `Cumul du jour : ${formatSeconds(dayCumul!.total)} (${dayCumul!.count} timers)` : null].filter(Boolean).join(' · ')}
                      onClick={own && originalEntry ? () => openEditor(originalEntry) : undefined}
                      onPointerDown={own && !isMerged && originalEntry
                        ? (event) => beginEdit(event, originalEntry, day, 'move')
                        : undefined}
                    >
                      <div className="flex items-center gap-1 truncate font-semibold">
                        {isMerged && <span className="rounded bg-primary/20 px-0.5 text-[9px]">{block.count}×</span>}
                        {!isMerged && own && <GripVertical className="h-2.5 w-2.5 shrink-0 opacity-40 group-hover:opacity-80" />}
                        {block.branch_name}
                      </div>
                      {block.note && <div className="truncate italic">{block.note}</div>}
                      <div className="truncate opacity-80">{block.project_name}</div>
                      <div className="flex items-center gap-1 truncate opacity-80"><span className="inline-block h-2 w-2 shrink-0 rounded-full ring-1 ring-white/70" style={{ background: block.user_color ?? 'currentColor' }} />{block.user_name}</div>
                      <div className="truncate font-mono opacity-80">
                        {formatTime(start)} – {block.ended_at ? formatTime(end) : 'En cours'}
                      </div>
                      <div className="truncate font-medium opacity-80">{formatSeconds(block.total_duration)}{showCumul && <span className="font-normal"> · Σ {formatSeconds(dayCumul!.total)}</span>}</div>
                      {own && !isMerged && (
                        <div
                          className="absolute inset-x-0 bottom-0 flex h-3 cursor-ns-resize items-center justify-center opacity-0 group-hover:opacity-100"
                          onPointerDown={originalEntry ? (event) => { event.stopPropagation(); beginEdit(event, originalEntry, day, 'resize') } : undefined}
                        >
                          <Pencil className="h-2 w-2" />
                        </div>
                      )}
                    </div>
                  )
                  })
                })()}
              </div>
            ))}
          </div>
        </div>
      </div>
      )}
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Clock3 className="h-3.5 w-3.5" />
        Affichage : {String(Math.floor(dayStartHour)).padStart(2, '0')}:{String(Math.round((dayStartHour % 1) * 60)).padStart(2, '0')} – {String(Math.floor(dayEndHour)).padStart(2, '0')}:{String(Math.round((dayEndHour % 1) * 60)).padStart(2, '0')}. Les blocs gris sont les activités des autres membres.
        {pending && <span className="font-medium text-foreground">Enregistrement…</span>}
      </div>
    </section>
  )
}
