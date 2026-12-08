import { useCallback, useEffect, useState } from 'react'
import * as api from '../lib/api'
import { useTimer } from '../lib/timer'
import type { Project, ProjectTimeSummary } from '../lib/types'
import { formatCompact, formatKpi, parseNum, slugify } from '../lib/types'
import ActivityCalendar from '../components/ActivityCalendar'
import ManualEntryModal from '../components/ManualEntryModal'
import { Avatar, Card, ColorPalette, Field, Modal, SectionLabel, StatusBadge } from '../components/ui'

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
  const [summaries, setSummaries] = useState<Record<string, ProjectTimeSummary>>({})
  const [showManual, setShowManual] = useState(false)
  const [showCreate, setShowCreate] = useState(false)
  const [dismissedOnboarding, setDismissedOnboarding] = useState(false)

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

  useEffect(() => {
    const completed = projects.filter(p => p.status === 'completed')
    Promise.all(completed.map(async p => [p.id, await api.getProjectTimeSummary(p.id).catch(() => null)] as const))
      .then(pairs => {
        const map: Record<string, ProjectTimeSummary> = {}
        for (const [id, s] of pairs) if (s) map[id] = s
        setSummaries(map)
      })
  }, [projects])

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
        <KpiCard label="Projets actifs" value={String(projects.length)} icon="▰" />
      </div>

      <section className="stack10">
        <SectionLabel>Mon activité</SectionLabel>
        <ActivityCalendar />
      </section>

      <section className="stack14">
        <div className="row">
          <SectionLabel>Mes projets</SectionLabel>
          <div className="spacer" />
          <button className="btn btn-soft btn-small" onClick={() => setShowCreate(s => !s)}>
            {showCreate ? '− Nouveau' : '+ Nouveau'}
          </button>
        </div>

        {showCreate && (
          <CreateProjectForm
            onCancel={() => setShowCreate(false)}
            onCreated={async () => { setShowCreate(false); await onProjectsChanged() }}
          />
        )}

        {projects.length === 0 && !loadingProjects ? (
          <Card>
            <div className="empty">
              <span className="empty-icon">📁</span>
              <strong>Vous n'avez pas encore de projet</strong>
              <span className="muted">Créez votre premier projet pour commencer à suivre votre temps.</span>
              <button className="btn btn-accent" onClick={() => setShowCreate(true)}>Créer un projet</button>
            </div>
          </Card>
        ) : (
          <div className="project-grid">
            {projects.map((p, idx) => (
              <button key={p.id} className="project-card-btn" onClick={() => onSelectProject(p)}>
                <Card className="project-card">
                  <div className="row gap10">
                    <Avatar name={p.name} size={32} colorIndex={idx} hex={p.color} />
                    <span className="project-card-name">{p.name}</span>
                  </div>
                  <div className="row">
                    {p.status === 'completed' ? <StatusBadge label="Terminé" tone="blue" /> : <StatusBadge label="Actif" />}
                    {p.status === 'completed' && summaries[p.id] && (
                      <>
                        <div className="spacer" />
                        <span className={`mono small strong ${summaries[p.id].delta_seconds >= 0 ? 'text-green' : 'text-red'}`}>
                          {summaries[p.id].delta_seconds >= 0 ? '+' : '-'}{formatCompact(Math.abs(summaries[p.id].delta_seconds))}
                        </span>
                      </>
                    )}
                  </div>
                </Card>
              </button>
            ))}
          </div>
        )}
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

function CreateProjectForm({ onCancel, onCreated }: { onCancel: () => void; onCreated: () => Promise<void> }) {
  const [name, setName] = useState('')
  const [budget, setBudget] = useState('')
  const [color, setColor] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function create() {
    setCreating(true)
    setError(null)
    try {
      await api.createProject(name.trim(), slugify(name), color, parseNum(budget))
      await onCreated()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setCreating(false)
    }
  }

  return (
    <Card>
      <div className="stack10">
        <Field label="Nom du projet">
          <input className="input" placeholder="Nom du projet" value={name} onChange={e => setName(e.target.value)} />
        </Field>
        <Field label="Budget HT (€) — optionnel">
          <input className="input" placeholder="Ex. 5000" value={budget} onChange={e => setBudget(e.target.value)} />
        </Field>
        <ColorPalette value={color} onChange={setColor} label="Couleur (optionnel)" />
        {error && <p className="error">{error}</p>}
        <div className="row gap8">
          <button className="btn btn-accent" disabled={!name.trim() || !slugify(name) || creating} onClick={create}>
            {creating ? '…' : 'Créer'}
          </button>
          <button className="btn btn-bordered" onClick={onCancel}>Annuler</button>
        </div>
      </div>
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
          <h2>Bienvenue sur SheTime !</h2>
          <p className="muted">Créez votre premier projet pour commencer à suivre votre temps.</p>
        </div>
        <Field label="Nom du projet">
          <input className="input" placeholder="Ex. Planet Motorsport" value={name} onChange={e => setName(e.target.value)} />
        </Field>
        <ColorPalette value={color} onChange={setColor} label="Couleur (optionnel)" />
        {error && <p className="error">{error}</p>}
        <button className="btn btn-accent btn-block" disabled={creating || !name.trim()} onClick={create}>
          {creating ? '…' : 'Créer mon premier projet'}
        </button>
        <button className="btn btn-plain btn-block muted" onClick={onClose}>Plus tard</button>
      </div>
    </Modal>
  )
}
