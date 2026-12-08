import { useEffect, useState } from 'react'
import * as api from '../lib/api'
import type { Project, ProjectTimeSummary } from '../lib/types'
import { formatDuration, formatEur } from '../lib/types'
import { Avatar, BudgetBar, Card, StatusBadge } from '../components/ui'

interface Props {
  projects: Project[]
  loadingProjects: boolean
  onSelectProject: (p: Project) => void
  onNewProject: () => void
}

type Filter = 'all' | 'active' | 'completed'

export default function ProjectsPage({ projects, loadingProjects, onSelectProject, onNewProject }: Props) {
  const [filter, setFilter] = useState<Filter>('all')
  const [summaries, setSummaries] = useState<Record<string, ProjectTimeSummary>>({})

  useEffect(() => {
    let cancelled = false
    Promise.all(projects.map(async p => [p.id, await api.getProjectTimeSummary(p.id).catch(() => null)] as const))
      .then(pairs => {
        if (cancelled) return
        const map: Record<string, ProjectTimeSummary> = {}
        for (const [id, s] of pairs) if (s) map[id] = s
        setSummaries(map)
      })
    return () => { cancelled = true }
  }, [projects])

  const counts = {
    all: projects.length,
    active: projects.filter(p => p.status !== 'completed').length,
    completed: projects.filter(p => p.status === 'completed').length,
  }
  const shown = projects.filter(p => filter === 'all' || (filter === 'completed' ? p.status === 'completed' : p.status !== 'completed'))

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Projets</h1>
          <p className="muted">{projects.length} projet{projects.length > 1 ? 's' : ''}</p>
        </div>
        <button className="btn btn-accent" onClick={onNewProject}>+ Nouveau projet</button>
      </div>

      <div className="segmented segmented-wide">
        <button className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>Tous ({counts.all})</button>
        <button className={filter === 'active' ? 'on' : ''} onClick={() => setFilter('active')}>En cours ({counts.active})</button>
        <button className={filter === 'completed' ? 'on' : ''} onClick={() => setFilter('completed')}>Terminés ({counts.completed})</button>
      </div>

      {loadingProjects ? (
        <p className="muted">Chargement…</p>
      ) : shown.length === 0 ? (
        <Card>
          <div className="empty">
            <span className="empty-icon">📁</span>
            <strong>{projects.length === 0 ? "Vous n'avez pas encore de projet" : 'Aucun projet dans cette catégorie'}</strong>
            {projects.length === 0 && <button className="btn btn-accent" onClick={onNewProject}>Créer un projet</button>}
          </div>
        </Card>
      ) : (
        <div className="project-grid">
          {shown.map((p, idx) => {
            const s = summaries[p.id]
            const pct = s && s.allocated_seconds > 0 ? Math.round((s.actual_seconds / s.allocated_seconds) * 100) : 0
            return (
              <button key={p.id} className="project-card-btn" onClick={() => onSelectProject(p)}>
                <Card className="project-card">
                  <div className="row gap10">
                    <Avatar name={p.name} size={32} colorIndex={idx} hex={p.color} />
                    <span className="project-card-name">{p.name}</span>
                  </div>
                  <div className="stack6">
                    <div className="row">
                      <span className="small muted mono">
                        {s ? `${formatDuration(s.actual_seconds)} / ${formatDuration(s.allocated_seconds)}` : '—'}
                      </span>
                      <div className="spacer" />
                      <span className="small strong">{s ? `${pct} %` : ''}</span>
                    </div>
                    <BudgetBar pct={Math.min(pct, 100)} height={5} />
                  </div>
                  <div className="row">
                    {p.status === 'completed' ? <StatusBadge label="Terminé" tone="blue" /> : <StatusBadge label="En cours" />}
                    <div className="spacer" />
                    {p.status === 'completed' && s ? (
                      <span className={`mono small strong ${s.delta_seconds >= 0 ? 'text-green' : 'text-red'}`}>
                        {s.delta_seconds >= 0 ? '+' : '-'}{formatDuration(Math.abs(s.delta_seconds))}
                      </span>
                    ) : p.budget_ht != null ? (
                      <span className="small muted">{formatEur(p.budget_ht)}</span>
                    ) : null}
                  </div>
                </Card>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
