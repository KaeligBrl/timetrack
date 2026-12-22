import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as api from '../lib/api'
import { resolvedColor } from '../lib/colors'
import { useTimer } from '../lib/timer'
import type { CalendarEntry } from '../lib/types'
import { formatCompact, formatDuration, toTimeInput } from '../lib/types'
import { ConfirmDialog, Spinner } from './ui'
import { noteKey } from '../lib/entry-groups'

const HOUR_HEIGHT = 52
const LEFT_WIDTH = 44
const DAY_ORDER: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 }
const MONTH_DAY_NAMES = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']

interface Block {
  id: string
  lastEntryId: string
  branchId: string
  branchName: string
  branchColor: string | null
  projectName: string
  userName: string
  userColor: string | null
  startedAt: Date
  endedAt: Date
  totalSeconds: number
  count: number
  note: string | null
}

function startOfWeek(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const diff = (x.getDay() + 6) % 7
  x.setDate(x.getDate() - diff)
  return x
}

function addDays(d: Date, n: number): Date {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()
}

function parseHour(s: string, fallback: number): number {
  const [h, m] = s.split(':').map(Number)
  return Number.isFinite(h) && Number.isFinite(m) ? h + m / 60 : fallback
}

function formatHour(h: number): string {
  const hh = Math.floor(h)
  const mm = Math.round((h - hh) * 60)
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`
}

function mergeByBranch(entries: CalendarEntry[]): Block[] {
  const byBranch = new Map<string, Block>()
  for (const e of entries) {
    // Même projet, même personne, même « Sur quoi tu travailles ? » : cumulés sur la journée
    const key = `${e.branch_id}|${e.user_id}|${noteKey(e.note)}`
    const existing = byBranch.get(key)
    if (existing) {
      if (e.ended_at > existing.endedAt) existing.endedAt = e.ended_at
      existing.lastEntryId = e.id
      existing.totalSeconds += e.duration_seconds
      existing.count += 1
      if (e.note?.trim()) existing.note = e.note.trim()
    } else {
      byBranch.set(key, {
        id: e.id, lastEntryId: e.id, branchId: e.branch_id,
        branchName: e.branch_name, branchColor: e.branch_color, projectName: e.project_name, userName: e.user_name, userColor: e.user_color,
        startedAt: e.started_at, endedAt: e.ended_at, totalSeconds: e.duration_seconds, count: 1, note: e.note?.trim() || null,
      })
    }
  }
  return [...byBranch.values()]
}

export default function ActivityCalendar({ projectId }: { projectId?: string }) {
  const { version } = useTimer()
  const [mode, setMode] = useState<'week' | 'month'>('week')
  const [ownOnly, setOwnOnly] = useState(true)
  const [weekStart, setWeekStart] = useState(() => startOfWeek(new Date()))
  const [monthDate, setMonthDate] = useState(() => new Date())
  const [entries, setEntries] = useState<CalendarEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [dayStartHour, setDayStartHour] = useState(8)
  const [dayEndHour, setDayEndHour] = useState(18)
  const [weekStartName, setWeekStartName] = useState('monday')
  const [weekEndName, setWeekEndName] = useState('friday')
  const [dues, setDues] = useState<api.OverviewBranch[]>([])
  const [editing, setEditing] = useState<{ block: Block; day: Date; x: number; y: number } | null>(null)

  useEffect(() => {
    api.getPreferences().then(p => {
      setDayStartHour(parseHour(p.day_start, 8))
      setDayEndHour(parseHour(p.day_end, 18))
      setWeekStartName(p.week_start)
      setWeekEndName(p.week_end)
    })
  }, [])

  const load = useCallback(async () => {
    let from: Date, to: Date
    if (mode === 'week') {
      from = weekStart
      to = addDays(weekStart, 7)
    } else {
      const first = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1)
      from = addDays(first, -7)
      to = new Date(first.getFullYear(), first.getMonth() + 1, 1)
    }
    setLoading(true)
    try {
      setEntries(await api.getCalendarEntries(from, to, ownOnly, projectId))
    } catch (e) {
      console.error('Calendar load error:', e)
    } finally {
      setLoading(false)
    }
  }, [mode, weekStart, monthDate, ownOnly, projectId])

  useEffect(() => { load() }, [load, version])

  useEffect(() => {
    api.getOverviewBranches()
      .then(bs => setDues(bs.filter(b => b.due_date && b.status !== 'completed' && (!projectId || b.project_id === projectId))))
      .catch(() => setDues([]))
  }, [projectId, version])

  const dueFor = useCallback((day: Date) => {
    const k = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`
    return dues.filter(b => b.due_date === k)
  }, [dues])

  const weekDays = useMemo(() => {
    const s = DAY_ORDER[weekStartName] ?? 1
    const e = DAY_ORDER[weekEndName] ?? 5
    const count = ((e - s + 7) % 7) + 1
    return Array.from({ length: count }, (_, i) => addDays(weekStart, i))
  }, [weekStart, weekStartName, weekEndName])

  const blocksFor = useCallback((day: Date) => {
    const dayEntries = entries.filter(e => sameDay(e.started_at, day)).sort((a, b) => a.started_at.getTime() - b.started_at.getTime())
    return mergeByBranch(dayEntries)
  }, [entries])

  const title = useMemo(() => {
    if (mode === 'week') {
      if (!weekDays.length) return ''
      const f = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short' })
      return `${f.format(weekDays[0])} – ${f.format(weekDays[weekDays.length - 1])}`
    }
    const s = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric' }).format(monthDate)
    return s.charAt(0).toUpperCase() + s.slice(1)
  }, [mode, weekDays, monthDate])

  function go(delta: number) {
    if (mode === 'week') setWeekStart(w => addDays(w, 7 * delta))
    else setMonthDate(m => new Date(m.getFullYear(), m.getMonth() + delta, 1))
  }

  function goToday() {
    setWeekStart(startOfWeek(new Date()))
    setMonthDate(new Date())
  }

  async function extendBlock(block: Block, newEnd: Date) {
    try {
      await api.extendTimeEntry(block.lastEntryId, newEnd)
    } catch (e) {
      console.error('extend error:', e)
    }
    await load()
  }

  return (
    <div className="calendar">
      <div className="calendar-toolbar">
        <span className="calendar-title">{title}</span>
        <div className="spacer" />
        <div className="segmented">
          <button className={mode === 'week' ? 'on' : ''} onClick={() => setMode('week')}>Semaine</button>
          <button className={mode === 'month' ? 'on' : ''} onClick={() => setMode('month')}>Mois</button>
        </div>
        <label className="checkbox">
          <input type="checkbox" checked={ownOnly} onChange={e => setOwnOnly(e.target.checked)} />
          Moi seul
        </label>
        <div className="calendar-nav">
          <button className="icon-btn" onClick={() => go(-1)} aria-label="Précédent">‹</button>
          <button className="btn btn-bordered btn-small" onClick={goToday}>Aujourd'hui</button>
          <button className="icon-btn" onClick={() => go(1)} aria-label="Suivant">›</button>
        </div>
      </div>

      {loading ? (
        <div className="calendar-loading"><Spinner /></div>
      ) : mode === 'week' ? (
        <WeekView
          days={weekDays}
          dayStartHour={dayStartHour}
          dayEndHour={dayEndHour}
          blocksFor={blocksFor}
          dueFor={dueFor}
          onEdit={(block, day, x, y) => setEditing({ block, day, x, y })}
          onExtend={extendBlock}
        />
      ) : (
        <MonthView monthDate={monthDate} blocksFor={blocksFor} dueFor={dueFor} />
      )}

      {editing && (
        <BlockEditPopover
          {...editing}
          onClose={() => setEditing(null)}
          onSaved={async () => { setEditing(null); await load() }}
        />
      )}
    </div>
  )
}

// ── Semaine ───────────────────────────────────────────────────────────────────

function WeekView({ days, dayStartHour, dayEndHour, blocksFor, dueFor, onEdit, onExtend }: {
  dueFor: (d: Date) => api.OverviewBranch[]
  days: Date[]
  dayStartHour: number
  dayEndHour: number
  blocksFor: (d: Date) => Block[]
  onEdit: (b: Block, day: Date, x: number, y: number) => void
  onExtend: (b: Block, end: Date) => void
}) {
  const totalHeight = Math.max(0, (dayEndHour - dayStartHour) * HOUR_HEIGHT)
  const hours: number[] = []
  for (let h = Math.floor(dayStartHour); h <= Math.ceil(dayEndHour); h++) hours.push(h)
  const headFmt = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric' })
  const today = new Date()

  return (
    <div className="week">
      <div className="week-header">
        <div style={{ width: LEFT_WIDTH }} />
        {days.map(d => {
          const s = headFmt.format(d)
          return (
            <div key={d.toISOString()} className={`week-head-day${sameDay(d, today) ? ' today' : ''}`}>
              {s.charAt(0).toUpperCase() + s.slice(1)}
              {dueFor(d).length > 0 && (
                <div className="week-due">
                  {dueFor(d).map(b => <span key={b.id} className={`due-chip${d < new Date(new Date().toDateString()) ? ' late' : ''}`} title={`Échéance : ${b.name} · ${b.project_name}`}>⚑ {b.name}</span>)}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div className="week-body" style={{ height: totalHeight }}>
        <div className="week-axis" style={{ width: LEFT_WIDTH, height: totalHeight }}>
          <span className="axis-label axis-edge" style={{ top: 0 }}>{formatHour(dayStartHour)}</span>
          {hours.map(h => {
            const top = (h - dayStartHour) * HOUR_HEIGHT
            if (top <= 6 || top >= totalHeight - 6) return null
            return <span key={h} className="axis-label" style={{ top }}>{String(h).padStart(2, '0')}h</span>
          })}
          <span className="axis-label axis-edge" style={{ top: totalHeight }}>{formatHour(dayEndHour)}</span>
        </div>
        {days.map(day => (
          <div key={day.toISOString()} className={`week-col${sameDay(day, today) ? ' today' : ''}`} style={{ height: totalHeight }}>
            {hours.map(h => {
              const top = (h - dayStartHour) * HOUR_HEIGHT
              if (top < 0 || top > totalHeight) return null
              return <div key={h} className="hour-line" style={{ top }} />
            })}
            {blocksFor(day).map(block => (
              <CalendarBlock
                key={block.id}
                block={block}
                day={day}
                dayStartHour={dayStartHour}
                maxHeight={totalHeight}
                onEdit={onEdit}
                onExtend={onExtend}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

function CalendarBlock({ block, day, dayStartHour, maxHeight, onEdit, onExtend }: {
  block: Block
  day: Date
  dayStartHour: number
  maxHeight: number
  onEdit: (b: Block, day: Date, x: number, y: number) => void
  onExtend: (b: Block, end: Date) => void
}) {
  const [delta, setDelta] = useState(0)
  const [dragging, setDragging] = useState(false)
  const draggedRef = useRef(false)

  const s = block.startedAt
  const startHour = s.getHours() + s.getMinutes() / 60 + s.getSeconds() / 3600
  const top = Math.max(0, (startHour - dayStartHour) * HOUR_HEIGHT)
  const baseH = Math.max(20, (block.totalSeconds / 3600) * HOUR_HEIGHT)
  const height = Math.max(16, Math.min(baseH + delta, Math.max(16, maxHeight - top)))
  const liveSeconds = Math.max(60, block.totalSeconds + Math.round((delta / HOUR_HEIGHT) * 3600))
  const color = resolvedColor(block.branchColor, block.branchName)

  function onHandleDown(e: React.PointerEvent) {
    e.stopPropagation()
    e.preventDefault()
    const startY = e.clientY
    const secsPerPx = 3600 / HOUR_HEIGHT
    let current = 0
    setDragging(true)
    draggedRef.current = false
    const move = (ev: PointerEvent) => {
      const raw = ev.clientY - startY
      if (Math.abs(raw) > 2) draggedRef.current = true
      const snapped = Math.trunc((raw * secsPerPx) / 300) * 300
      current = snapped / secsPerPx
      setDelta(current)
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setDragging(false)
      setDelta(0)
      const extraSecs = Math.round((current / HOUR_HEIGHT) * 3600)
      if (extraSecs === 0) return
      const newEnd = new Date(block.endedAt.getTime() + extraSecs * 1000)
      if (newEnd > block.startedAt) onExtend(block, newEnd)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  return (
    <div
      className={`cal-block${dragging ? ' dragging' : ''}`}
      style={{ top, height, background: color }}
      title={`${block.branchName}${block.note ? ` — ${block.note}` : ''} · ${block.projectName} · ${block.userName}\n${formatCompact(block.totalSeconds)}${block.count > 1 ? ` (${block.count} sessions)` : ''}`}
      onClick={e => {
        if (draggedRef.current) { draggedRef.current = false; return }
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect()
        onEdit(block, day, r.right, r.top)
      }}
    >
      <span className="cal-block-name">{block.count > 1 && <span className="cal-block-count">{block.count}× </span>}{block.branchName}</span>
      {block.note && height > 28 && <span className="cal-block-sub" style={{ fontStyle: 'italic' }}>{block.note}</span>}
      {height > 28 && <span className="cal-block-sub">{block.projectName}</span>}
      {height > 40 && <span className="cal-block-user"><span className="cal-dot" style={{ background: block.userColor ?? '#fff' }} />{block.userName}</span>}
      {height > 28 && <span className="cal-block-dur">{formatCompact(dragging ? liveSeconds : block.totalSeconds)}</span>}
      <span className="cal-block-handle" onPointerDown={onHandleDown} onClick={e => e.stopPropagation()} />
    </div>
  )
}

// ── Popover d'édition ─────────────────────────────────────────────────────────

function BlockEditPopover({ block, day, x, y, onClose, onSaved }: {
  block: Block
  day: Date
  x: number
  y: number
  onClose: () => void
  onSaved: () => void
}) {
  const [start, setStart] = useState(toTimeInput(block.startedAt))
  const [end, setEnd] = useState(toTimeInput(block.endedAt))
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const combine = (t: string) => {
    const [h, m] = t.split(':').map(Number)
    return new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m, 0, 0)
  }
  const secs = Math.max(0, Math.floor((combine(end).getTime() - combine(start).getTime()) / 1000))

  const width = 260
  const left = Math.min(x + 8, window.innerWidth - width - 12)
  const top = Math.min(Math.max(12, y), window.innerHeight - 260)

  async function save() {
    setError(null)
    setSaving(true)
    try {
      await api.updateTimeEntryRange(block.lastEntryId, combine(start), combine(end))
      onSaved()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  async function remove() {
    setConfirm(false)
    setDeleting(true)
    try {
      await api.deleteTimeEntry(block.lastEntryId)
      onSaved()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <div className="popover-backdrop" onMouseDown={onClose} />
      <div className="popover" style={{ left, top, width }}>
        <div className="popover-head">
          <strong>{block.branchName}</strong>
          <span className="muted">{block.projectName}</span>
          <span className="cal-block-user muted"><span className="cal-dot" style={{ background: block.userColor ?? 'currentColor' }} />{block.userName}</span>
        </div>
        <div className="divider" />
        <div className="row gap16">
          <label className="field">
            <span className="field-label-sm">Début</span>
            <input className="input" type="time" value={start} onChange={e => setStart(e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label-sm">Fin</span>
            <input className="input" type="time" value={end} onChange={e => setEnd(e.target.value)} />
          </label>
        </div>
        {secs > 0 && <span className="mono muted small">{formatDuration(secs)}</span>}
        {error && <span className="error">{error}</span>}
        <div className="divider" />
        <div className="row">
          <button className="btn btn-bordered btn-small btn-trash" title="Supprimer" disabled={saving || deleting} onClick={() => setConfirm(true)}>
            {deleting ? '…' : '🗑'}
          </button>
          <div className="spacer" />
          <button className="btn btn-plain btn-small" disabled={saving || deleting} onClick={onClose}>Annuler</button>
          <button className="btn btn-accent btn-small" disabled={saving || deleting || secs <= 0} onClick={save}>
            {saving ? '…' : 'Enregistrer'}
          </button>
        </div>
      </div>
      <ConfirmDialog
        open={confirm}
        title="Supprimer cette entrée ?"
        message="Cette action est irréversible."
        confirmLabel="Supprimer"
        danger
        onConfirm={remove}
        onCancel={() => setConfirm(false)}
      />
    </>
  )
}

// ── Mois ──────────────────────────────────────────────────────────────────────

function MonthView({ monthDate, blocksFor, dueFor }: { monthDate: Date; blocksFor: (d: Date) => Block[]; dueFor: (d: Date) => api.OverviewBranch[] }) {
  const first = new Date(monthDate.getFullYear(), monthDate.getMonth(), 1)
  const offset = (first.getDay() + 6) % 7
  const daysInMonth = new Date(monthDate.getFullYear(), monthDate.getMonth() + 1, 0).getDate()
  const cells: (Date | null)[] = Array(offset).fill(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(monthDate.getFullYear(), monthDate.getMonth(), d))
  while (cells.length % 7 !== 0) cells.push(null)
  const today = new Date()

  return (
    <div className="month">
      <div className="month-head">
        {MONTH_DAY_NAMES.map(n => <div key={n}>{n}</div>)}
      </div>
      <div className="month-grid">
        {cells.map((day, i) => {
          if (!day) return <div key={i} className="month-cell empty" />
          const blocks = blocksFor(day)
          const total = blocks.reduce((s, b) => s + b.totalSeconds, 0)
          const isToday = sameDay(day, today)
          return (
            <div key={i} className="month-cell">
              <div className="month-cell-head">
                <span className={`month-num${isToday ? ' today' : ''}`}>{day.getDate()}</span>
                {total > 0 && <span className="mono muted tiny">{formatCompact(total)}</span>}
              </div>
              {dueFor(day).map(b => <span key={b.id} className="due-chip" title={`Échéance : ${b.name} · ${b.project_name}`}>⚑ {b.name}</span>)}
              {blocks.slice(0, 3).map(b => {
                const c = resolvedColor(b.branchColor, b.branchName)
                return (
                  <span key={b.id} className="month-chip" style={{ color: c, background: `${c}2E` }} title={`${b.branchName} · ${b.projectName} · ${b.userName}`}>{b.userColor && <span className="cal-dot" style={{ background: b.userColor }} />}{b.branchName}</span>
                )
              })}
              {blocks.length > 3 && <span className="muted tiny">+{blocks.length - 3}</span>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
