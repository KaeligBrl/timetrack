import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { formatSeconds } from '../lib/types'

interface ProjectWithBranches {
  id: string
  name: string
  color: string | null
  branches?: { id: string; name: string }[]
}

export default function TimerPage() {
  const [projects, setProjects] = useState<ProjectWithBranches[]>([])
  const [expandedProject, setExpandedProject] = useState<string | null>(null)
  const [branches, setBranches] = useState<Record<string, { id: string; name: string }[]>>({})
  const [loadingBranches, setLoadingBranches] = useState<string | null>(null)
  const [activeEntry, setActiveEntry] = useState<{ id: string; started_at: string; branchName: string; projectName: string } | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [starting, setStarting] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [userId, setUserId] = useState<string | null>(null)

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => { if (user) setUserId(user.id) })
  }, [])

  useEffect(() => {
    if (!userId) return
    loadAll()
  }, [userId])

  useEffect(() => {
    if (!activeEntry) return
    const start = new Date(activeEntry.started_at).getTime()
    setElapsed(Math.floor((Date.now() - start) / 1000))
    const id = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000)
    return () => clearInterval(id)
  }, [activeEntry])

  async function loadAll() {
    setLoading(true)
    await Promise.all([loadProjects(), checkActive()])
    setLoading(false)
  }

  async function loadProjects() {
    const { data } = await supabase
      .from('projects')
      .select('id, name, color, member_filter:project_members!inner(user_id)')
      .eq('member_filter.user_id', userId!)
      .eq('status', 'active')
    if (data) setProjects(data.map((r: Record<string, unknown>) => ({ id: r.id as string, name: r.name as string, color: r.color as string | null })))
  }

  async function checkActive() {
    const { data } = await supabase
      .from('time_entries')
      .select('id, started_at, branches(name, projects(name))')
      .eq('user_id', userId!)
      .is('ended_at', null)
      .limit(1)
    if (data?.[0]) {
      const e = data[0] as Record<string, unknown>
      const branch = e.branches as Record<string, unknown> | null
      const project = branch?.projects as Record<string, unknown> | null
      setActiveEntry({ id: e.id as string, started_at: e.started_at as string, branchName: branch?.name as string ?? '—', projectName: project?.name as string ?? '—' })
    } else {
      setActiveEntry(null)
    }
  }

  async function loadBranches(projectId: string) {
    setLoadingBranches(projectId)
    const { data } = await supabase
      .from('branches')
      .select('id, name')
      .eq('project_id', projectId)
      .eq('status', 'active')
    if (data) setBranches(prev => ({ ...prev, [projectId]: data as { id: string; name: string }[] }))
    setLoadingBranches(null)
  }

  async function startTimer(branchId: string) {
    setStarting(branchId)
    await supabase.rpc('start_timer', { p_branch_id: branchId })
    setStarting(null)
    await loadAll()
  }

  async function stopTimer() {
    await supabase.rpc('stop_timer')
    setActiveEntry(null)
    setElapsed(0)
  }

  return (
    <div className="page">
      <div>
        <h2>Timer</h2>
        <p className="muted">Démarrez et gérez votre suivi de temps.</p>
      </div>

      {/* Timer actif */}
      {activeEntry ? (
        <div className="card">
          <div className="card-body">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
              <span className="timer-pulse" />
              <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Timer actif</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
              <div>
                <p style={{ fontSize: 20, fontWeight: 700 }}>{activeEntry.branchName}</p>
                <p className="muted">{activeEntry.projectName}</p>
              </div>
              <span style={{ fontSize: 48, fontWeight: 700, fontFamily: 'monospace', color: 'var(--fg)' }}>{formatSeconds(elapsed)}</span>
            </div>
            <button className="btn btn-danger" style={{ marginTop: 16, width: '100%' }} onClick={stopTimer}>■ Arrêter le timer</button>
          </div>
        </div>
      ) : (
        <div className="card">
          <div className="card-body" style={{ display: 'flex', alignItems: 'center', gap: 12, color: 'var(--muted)' }}>
            <span style={{ fontSize: 28 }}>⏱</span>
            <div>
              <p style={{ fontWeight: 600 }}>Aucun timer actif</p>
              <p className="muted">Sélectionnez un projet et une tâche ci-dessous pour démarrer.</p>
            </div>
          </div>
        </div>
      )}

      {/* Démarrer un timer */}
      {!activeEntry && (
        <section>
          <div className="section-header"><h3 className="section-title">Démarrer un timer</h3></div>
          {loading ? <p className="muted">Chargement…</p> : projects.length === 0 ? (
            <div className="empty-state"><p className="empty-title">Aucun projet actif</p></div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 }}>
              {projects.map(p => (
                <div key={p.id} className="card">
                  <div className="card-body">
                    <button
                      style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', cursor: 'pointer', width: '100%', padding: 0, marginBottom: 8 }}
                      onClick={() => {
                        const isOpen = expandedProject === p.id
                        setExpandedProject(isOpen ? null : p.id)
                        if (!isOpen && !branches[p.id]) loadBranches(p.id)
                      }}
                    >
                      {p.color && <div style={{ width: 8, height: 8, borderRadius: '50%', background: p.color, flexShrink: 0 }} />}
                      <span style={{ fontWeight: 600, fontSize: 13, color: 'var(--fg)', flex: 1, textAlign: 'left' }}>{p.name}</span>
                      <span style={{ color: 'var(--muted)', fontSize: 11 }}>{expandedProject === p.id ? '▲' : '▼'}</span>
                    </button>
                    {expandedProject === p.id && (
                      loadingBranches === p.id ? <p className="muted-xs">Chargement…</p> :
                      (branches[p.id] ?? []).length === 0 ? <p className="muted-xs">Aucune tâche active</p> :
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {(branches[p.id] ?? []).map(b => (
                          <button
                            key={b.id}
                            className="btn btn-outline-primary btn-sm"
                            style={{ textAlign: 'left', justifyContent: 'flex-start' }}
                            disabled={starting === b.id}
                            onClick={() => startTimer(b.id)}
                          >
                            {starting === b.id ? '…' : `▶ ${b.name}`}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
