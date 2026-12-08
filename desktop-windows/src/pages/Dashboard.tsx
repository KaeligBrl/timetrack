import { useEffect, useState } from 'react'
import { supabase, rpcFetch } from '../lib/supabase'
import type { Project, ActiveEntry } from '../lib/types'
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
}

export default function Dashboard({ onSelectProject }: Props) {
  const [projects, setProjects] = useState<Project[]>([])
  const [recentEntries, setRecentEntries] = useState<RecentEntry[]>([])
  const [activeTimer, setActiveTimer] = useState<{ entry: ActiveEntry; branchName: string; projectName: string } | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [loading, setLoading] = useState(true)
  const [userId, setUserId] = useState<string | null>(null)
  const [todaySeconds, setTodaySeconds] = useState(0)
  const [weekSeconds, setWeekSeconds] = useState(0)
  // Create project
  const [showCreate, setShowCreate] = useState(false)
  const [newName, setNewName] = useState('')
  const [newBudget, setNewBudget] = useState('')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  // Manual entry
  const [showManual, setShowManual] = useState(false)
  const [manualBranchId, setManualBranchId] = useState('')
  const [manualHours, setManualHours] = useState('0')
  const [manualMinutes, setManualMinutes] = useState('0')
  const [manualDate, setManualDate] = useState(new Date().toISOString().split('T')[0])
  const [savingManual, setSavingManual] = useState(false)
  const [allBranches, setAllBranches] = useState<{ id: string; name: string; project_name: string }[]>([])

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
    await Promise.all([loadProjects(), loadRecentEntries(), checkActiveTimer(), loadKpis()])
    setLoading(false)
  }

  async function loadKpis() {
    const now = new Date()
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()
    const day = now.getDay()
    const diff = day === 0 ? 6 : day - 1
    const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diff).toISOString()

    const { data: todayData } = await supabase
      .from('time_entries')
      .select('duration_seconds')
      .eq('user_id', userId!)
      .gte('started_at', todayStart)
      .not('ended_at', 'is', null)
    setTodaySeconds((todayData ?? []).reduce((s: number, e: { duration_seconds: number | null }) => s + (e.duration_seconds ?? 0), 0))

    const { data: weekData } = await supabase
      .from('time_entries')
      .select('duration_seconds')
      .eq('user_id', userId!)
      .gte('started_at', weekStart)
      .not('ended_at', 'is', null)
    setWeekSeconds((weekData ?? []).reduce((s: number, e: { duration_seconds: number | null }) => s + (e.duration_seconds ?? 0), 0))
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
    setRecentEntries(data.map((e: Record<string, unknown>) => {
      const branch = e.branches as Record<string, unknown> | null
      const project = branch?.projects as Record<string, unknown> | null
      return {
        id: e.id as string,
        started_at: e.started_at as string,
        duration_seconds: e.duration_seconds as number | null,
        branch_name: branch?.name as string ?? '—',
        project_name: project?.name as string ?? '—',
      }
    }))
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
    await Promise.all([loadRecentEntries(), loadKpis()])
  }

  async function createProject(e: React.FormEvent) {
    e.preventDefault()
    setCreating(true)
    setCreateError(null)
    const slug = newName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
    const { error } = await supabase.from('projects').insert({
      name: newName,
      slug,
      status: 'active',
      budget_ht: newBudget ? parseFloat(newBudget) : null,
    })
    setCreating(false)
    if (error) { setCreateError(error.message); return }
    setNewName(''); setNewBudget(''); setShowCreate(false)
    await loadProjects()
  }

  async function loadBranchesForManual() {
    const { data } = await supabase
      .from('branches')
      .select('id, name, projects(name)')
      .eq('status', 'active')
    if (!data) return
    setAllBranches(data.map((b: Record<string, unknown>) => ({
      id: b.id as string,
      name: b.name as string,
      project_name: (b.projects as Record<string, unknown> | null)?.name as string ?? '—',
    })))
  }

  async function saveManual(e: React.FormEvent) {
    e.preventDefault()
    if (!manualBranchId) return
    setSavingManual(true)
    const totalSeconds = (parseFloat(manualHours) || 0) * 3600 + (parseFloat(manualMinutes) || 0) * 60
    if (totalSeconds <= 0) { setSavingManual(false); return }
    const start = new Date(`${manualDate}T09:00:00`)
    const end = new Date(start.getTime() + totalSeconds * 1000)
    try {
      await rpcFetch('create_manual_time_entry', {
        p_branch_id: manualBranchId,
        p_started_at: start.toISOString(),
        p_ended_at: end.toISOString(),
      })
    } catch (e) {
      console.error('[saveManual]', e)
      alert(`Erreur saisie manuelle : ${e}`)
      setSavingManual(false)
      return
    }
    setSavingManual(false)
    setShowManual(false)
    setManualHours('0'); setManualMinutes('0'); setManualBranchId('')
    await Promise.all([loadRecentEntries(), loadKpis()])
  }

  const active = projects.filter(p => p.status === 'active')
  const completed = projects.filter(p => p.status === 'completed')

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2>Dashboard</h2>
          <p className="muted">Vue d'ensemble de votre activité</p>
        </div>
        <div className="page-actions">
          <button className="btn btn-outline" onClick={() => { setShowManual(!showManual); if (!showManual) loadBranchesForManual() }}>
            + Saisie manuelle
          </button>
          <button className="btn btn-primary" onClick={() => setShowCreate(!showCreate)}>
            + Nouveau projet
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="kpi-row">
        <div className="kpi-card">
          <span className="kpi-label">Aujourd'hui</span>
          <span className="kpi-value">{formatSeconds(todaySeconds + (activeTimer ? elapsed : 0))}</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Cette semaine</span>
          <span className="kpi-value">{formatSeconds(weekSeconds)}</span>
        </div>
        <div className="kpi-card">
          <span className="kpi-label">Projets actifs</span>
          <span className="kpi-value">{active.length}</span>
        </div>
      </div>

      {/* Saisie manuelle */}
      {showManual && (
        <div className="card">
          <div className="card-header"><h3 className="card-title">Saisie manuelle</h3></div>
          <div className="card-body">
            <form onSubmit={saveManual} className="form-col">
              <label className="form-label">Tâche
                <select className="field-select" value={manualBranchId} onChange={e => setManualBranchId(e.target.value)} required>
                  <option value="">Sélectionner une tâche…</option>
                  {allBranches.map(b => <option key={b.id} value={b.id}>{b.project_name} · {b.name}</option>)}
                </select>
              </label>
              <div style={{ display: 'flex', gap: 12 }}>
                <label className="form-label" style={{ flex: 1 }}>Heures
                  <input className="field-input" type="number" min="0" value={manualHours} onChange={e => setManualHours(e.target.value)} />
                </label>
                <label className="form-label" style={{ flex: 1 }}>Minutes
                  <input className="field-input" type="number" min="0" max="59" value={manualMinutes} onChange={e => setManualMinutes(e.target.value)} />
                </label>
                <label className="form-label" style={{ flex: 2 }}>Date
                  <input className="field-input" type="date" value={manualDate} onChange={e => setManualDate(e.target.value)} />
                </label>
              </div>
              <div className="btn-row">
                <button className="btn btn-primary" type="submit" disabled={savingManual}>{savingManual ? '…' : 'Ajouter'}</button>
                <button className="btn btn-outline" type="button" onClick={() => setShowManual(false)}>Annuler</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Créer projet */}
      {showCreate && (
        <div className="card">
          <div className="card-header"><h3 className="card-title">Nouveau projet</h3></div>
          <div className="card-body">
            <form onSubmit={createProject} className="form-col">
              <label className="form-label">Nom du projet
                <input className="field-input" value={newName} onChange={e => setNewName(e.target.value)} required placeholder="Ex. Planet Motorsport" />
              </label>
              <label className="form-label">Budget HT (€) — optionnel
                <input className="field-input" type="number" min="0" step="0.01" value={newBudget} onChange={e => setNewBudget(e.target.value)} placeholder="Ex. 5000" />
              </label>
              {createError && <p className="error">{createError}</p>}
              <div className="btn-row">
                <button className="btn btn-primary" type="submit" disabled={creating || !newName}>{creating ? '…' : 'Créer'}</button>
                <button className="btn btn-outline" type="button" onClick={() => setShowCreate(false)}>Annuler</button>
              </div>
            </form>
          </div>
        </div>
      )}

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
          <p className="muted">Créez votre premier projet ci-dessus.</p>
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
