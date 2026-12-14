import { dueInfo } from '../lib/due'
import { useCallback, useEffect, useState } from 'react'
import * as api from '../lib/api'
import { useTimer } from '../lib/timer'
import type { Project } from '../lib/types'
import { formatKpi, slugify } from '../lib/types'
import ActivityCalendar from '../components/ActivityCalendar'
import ManualEntryModal from '../components/ManualEntryModal'
import { Card, ColorPalette, Field, Modal, SectionLabel } from '../components/ui'

interface Props {
  projects: Project[]
  loadingProjects: boolean
  onSelectProject: (p: Project) => void
  onProjectsChanged: () => Promise<void>
}

export default function Dashboard({ projects, loadingProjects, onSelectProject, onProjectsChanged }: Props) {
  const { version } = useTimer()
  const [todaySeconds, setTodaySeconds] = useState(0)
  const [weekSeconds, setWeekSeconds] = useState(0)
  const [showManual, setShowManual] = useState(false)
  const [dismissedOnboarding, setDismissedOnboarding] = useState(false)
  const [dues, setDues] = useState<api.OverviewBranch[]>([])

  useEffect(() => {
    api.getOverviewBranches().then(bs => setDues(
      bs.filter(b => b.status !== 'completed' && b.due_date && (dueInfo(b.due_date)?.days ?? 99) <= 7)
        .sort((a, b) => (a.due_date ?? '').localeCompare(b.due_date ?? '')),
    )).catch(() => setDues([]))
  }, [version])

  const loadKpis = useCallback(async () => {
    try {
      const rows = await api.getRecentEntries()
      const now = new Date()
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
      const weekStart = new Date(todayStart)
      weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7))
      setTodaySeconds(rows.filter(r => r.started_at >= todayStart).reduce((s, r) => s + r.duration_seconds, 0))
      setWeekSeconds(rows.filter(r => r.started_at >= weekStart).reduce((s, r) => s + r.duration_seconds, 0))
    } catch (e) {
      console.error('KPI load error:', e)
    }
  }, [])

  useEffect(() => { loadKpis() }, [loadKpis, version])

  async function reloadAll() {
    await Promise.all([loadKpis(), onProjectsChanged()])
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">Vue d'ensemble de votre activité</p>
        </div>
        <button className="btn btn-soft" onClick={() => setShowManual(true)}>⊕ Saisie manuelle</button>
      </div>

      <div className="kpi-row">
        <KpiCard label="Aujourd'hui" value={formatKpi(todaySeconds)} icon="◷" />
        <KpiCard label="Cette semaine" value={formatKpi(weekSeconds)} icon="▦" />
        <KpiCard label="Clients actifs" value={String(projects.length)} icon="▰" />
      </div>

      {dues.length > 0 && (
        <section className="stack10">
          <SectionLabel>Échéances · en retard et 7 prochains jours</SectionLabel>
          <Card>
            <div className="stack8">
              {dues.map(b => {
                const d = dueInfo(b.due_date)!
                const p = projects.find(x => x.id === b.project_id)
                const pct = b.allocated_hours > 0 ? Math.round((b.logged_seconds / 3600 / b.allocated_hours) * 100) : 0
                return (
                  <button key={b.id} className="due-row" onClick={() => p && onSelectProject(p)}>
                    <span className={`due-chip${d.late ? ' late' : ''}`}>⚑ {d.label}</span>
                    <span className="strong small ellipsis">{b.name}</span>
                    <span className="muted small ellipsis">{b.project_name}</span>
                    <div className="spacer" />
                    {b.assignees.map(a => <span key={a.id} className="cal-dot" title={a.name} style={{ background: a.color ?? '#999' }} />)}
                    <span className="mono tiny-11 muted">{pct}%</span>
                  </button>
                )
              })}
            </div>
          </Card>
        </section>
      )}

      <section className="stack10">
        <SectionLabel>Mon activité</SectionLabel>
        <ActivityCalendar />
      </section>

      <ManualEntryModal open={showManual} onClose={() => setShowManual(false)} onSaved={reloadAll} />

      <FirstProjectModal
        open={!loadingProjects && projects.length === 0 && !dismissedOnboarding}
        onClose={() => setDismissedOnboarding(true)}
        onCreated={onProjectsChanged}
      />
    </div>
  )
}

function KpiCard({ label, value, icon }: { label: string; value: string; icon: string }) {
  return (
    <Card>
      <div className="kpi-top">
        <span className="kpi-label">{label}</span>
        <span className="accent">{icon}</span>
      </div>
      <div className="kpi-value">{value}</div>
    </Card>
  )
}

function FirstProjectModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: () => Promise<void> }) {
  const [name, setName] = useState('')
  const [color, setColor] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function create() {
    setCreating(true)
    setError(null)
    try {
      await api.createProject(name.trim(), slugify(name), color, null)
      setName('')
      setColor(null)
      await onCreated()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setCreating(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} width={420}>
      <div className="onboarding">
        <div className="onboarding-head">
          <span className="onboarding-emoji">🚀</span>
          <h2>Bienvenue sur Sheb’app !</h2>
          <p className="muted">Créez votre premier client pour commencer à suivre votre temps.</p>
        </div>
        <Field label="Nom du client">
          <input className="input" placeholder="Ex. Planet Motorsport" value={name} onChange={e => setName(e.target.value)} />
        </Field>
        <ColorPalette value={color} onChange={setColor} label="Couleur (optionnel)" />
        {error && <p className="error">{error}</p>}
        <button className="btn btn-accent btn-block" disabled={creating || !name.trim()} onClick={create}>
          {creating ? '…' : 'Créer mon premier client'}
        </button>
        <button className="btn btn-plain btn-block muted" onClick={onClose}>Plus tard</button>
      </div>
    </Modal>
  )
}
