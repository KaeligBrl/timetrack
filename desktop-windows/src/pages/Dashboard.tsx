import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Project, Branch, ActiveEntry } from '../lib/types'
import { formatSeconds } from '../lib/types'

interface Props {
  onSelectProject: (project: Project) => void
}

interface RecentEntry {
  id: string
  started_at: string
  duration_seconds: number | null
  branch_name: string
  project_name: string
  project_slug: string
}

export default function Dashboard({ onSelectProject }: Props) {
  const [projects, setProjects] = useState<Project[]>([])
  const [recentEntries, setRecentEntries] = useState<RecentEntry[]>([])
  const [activeTimer, setActiveTimer] = useState<{ entry: ActiveEntry; branchName: string; projectName: string } | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [loading, setLoading] = useState(true)
  const [userId, setUserId] = useState<string | null>(null)

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) setUserId(user.id)
    })
  }, [])

  useEffect(() => {
    if (!userId) return
    loadAll()
  }, [userId])

  useEffect(() => {
    if (!activeTimer) return
    const start = new Date(activeTimer.entry.started_at).getTime()
    setElapsed(Math.floor((Date.now() - start) / 1000))
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000)
    return () => clearInterval(id)
  }, [activeTimer])

  async function loadAll() {
    setLoading(true)
    await Promise.all([loadProjects(), loadRecentEntries(), checkActiveTimer()])
    setLoading(false)
  }

  async function loadProjects() {
    const { data } = await supabase
      .from('projects')
      .select('id, name, slug, status, created_by, created_at, color, completed_at, budget_ht, member_filter:project_members!inner(user_id), all_members:project_members(count)')
      .eq('member_filter.user_id', userId!)
      .in('status', ['active', 'completed'])
    if (!data) return
    const mapped = data.map((r: Record<string, unknown>) => {
      const allMembers = r.all_members as Array<{ count: number }> | null
      return {
        id: r.id as string,
        name: r.name as string,
        slug: r.slug as string,
        status: r.status as 'active' | 'completed' | 'archived',
        created_by: r.created_by as string,
        created_at: r.created_at as string,
        color: (r.color as string | null) ?? null,
        completed_at: (r.completed_at as string | null) ?? null,
        budget_ht: (r.budget_ht as number | null) ?? null,
        member_count: Number(allMembers?.[0]?.count ?? 0),
      }
    })
    setProjects(mapped)
  }

  async function loadRecentEntries() {
    const { data } = await supabase
      .from('time_entries')
      .select('id, started_at, duration_seconds, branches(name, projects(name, slug))')
      .eq('user_id', userId!)
      .not('ended_at', 'is', null)
      .order('started_at', { ascending: false })
      .limit(50)
    if (!data) return
    const entries = data.map((e: Record<string, unknown>) => {
      const branch = e.branches as Record<string, unknown> | null
      const project = branch?.projects as Record<string, unknown> | null
      return {
        id: e.id as string,
        started_at: e.started_at as string,
        duration_seconds: e.duration_seconds as number | null,
        branch_name: branch?.name as string ?? '—',
        project_name: project?.name as string ?? '—',
        project_slug: project?.slug as string ?? '',
      }
    })
    setRecentEntries(entries)
  }

  async function checkActiveTimer() {
    const { data } = await supabase
      .from('time_entries')
      .select('id, started_at, user_id, branches(name, projects(name))')
      .eq('user_id', userId!)
      .is('ended_at', null)
      .limit(1)
    if (data?.[0]) {
      const e = data[0] as Record<string, unknown>
      const branch = e.branches as Record<string, unknown> | null
      const project = branch?.projects as Record<string, unknown> | null
      setActiveTimer({
        entry: { id: e.id as string, started_at: e.started_at as string, user_id: e.user_id as string },
        branchName: branch?.name as string ?? '—',
        projectName: project?.name as string ?? '—',
      })
    } else {
      setActiveTimer(null)
    }
  }

  async function stopTimer() {
    await supabase.rpc('stop_timer')
    setActiveTimer(null)
    setElapsed(0)
    await loadRecentEntries()
  }

  const active = projects.filter(p => p.status === 'active')
  const completed = projects.filter(p => p.status === 'completed')

  return (
    <div className="page">
      <h2>Dashboard</h2>

      {/* Timer actif */}
      {activeTimer && (
        <div className="active-timer-banner">
          <div className="timer-banner-left">
            <span className="timer-pulse" />
            <div>
              <p className="timer-banner-task">{activeTimer.branchName}</p>
              <p className="timer-banner-project">{activeTimer.projectName}</p>
            </div>
          </div>
          <div className="timer-banner-right">
            <span className="timer-elapsed-big">{formatSeconds(elapsed)}</span>
            <button className="btn btn-stop-sm" onClick={stopTimer}>■ Arrêter</button>
          </div>
        </div>
      )}

      {/* Projets */}
      {loading ? (
        <p className="muted">Chargement…</p>
      ) : projects.length === 0 ? (
        <div className="empty-state">
          <p className="empty-title">Aucun projet</p>
          <p className="muted">Créez votre premier projet depuis l'app web.</p>
        </div>
      ) : (
        <>
          {active.length > 0 && (
            <section>
              <div className="section-header">
                <h3 className="section-title">Mes projets</h3>
                <span className="section-count">{active.length} {active.length === 1 ? 'projet' : 'projets'}</span>
              </div>
              <div className="project-grid">
                {active.map(p => <ProjectCard key={p.id} project={p} onClick={() => onSelectProject(p)} />)}
              </div>
            </section>
          )}
          {completed.length > 0 && (
            <section>
              <div className="section-header">
                <h3 className="section-title">Terminés</h3>
              </div>
              <div className="project-grid">
                {completed.map(p => <ProjectCard key={p.id} project={p} onClick={() => onSelectProject(p)} />)}
              </div>
            </section>
          )}
        </>
      )}

      {/* Activité récente */}
      {recentEntries.length > 0 && (
        <section>
          <div className="section-header">
            <h3 className="section-title">Activité récente</h3>
            <span className="section-count">{recentEntries.length} sessions</span>
          </div>
          <div className="history-card">
            {recentEntries.map(e => (
              <div key={e.id} className="history-row">
                <div className="history-info">
                  <p className="history-task">{e.branch_name}</p>
                  <p className="history-meta">
                    {e.project_name} · {new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date(e.started_at))}
                  </p>
                </div>
                <span className="history-duration">{formatSeconds(e.duration_seconds ?? 0)}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

function ProjectCard({ project, onClick }: { project: Project; onClick: () => void }) {
  return (
    <button className="project-card" onClick={onClick}>
      <div className="project-card-header">
        {project.color && <div className="project-dot" style={{ background: project.color }} />}
        <span className="project-name">{project.name}</span>
      </div>
      <div className="project-card-footer">
        <span className={`badge ${project.status === 'active' ? 'badge-active' : 'badge-done'}`}>
          {project.status === 'active' ? 'Actif' : 'Terminé'}
        </span>
        {project.member_count !== undefined && (
          <span className="project-members">{project.member_count} {project.member_count === 1 ? 'membre' : 'membres'}</span>
        )}
      </div>
    </button>
  )
}
