import { useEffect, useState, useRef } from 'react'
import { supabase } from '../lib/supabase'
import type { Branch, Project } from '../lib/types'

interface Props {
  project: Project
  onBack: () => void
}

export default function ProjectDetail({ project, onBack }: Props) {
  const [branches, setBranches] = useState<Branch[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTimerBranchId, setActiveTimerBranchId] = useState<string | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [_timerStartedAt, setTimerStartedAt] = useState<Date | null>(null)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    loadBranches()
    checkActiveTimer()
    return () => { if (intervalRef.current) clearInterval(intervalRef.current) }
  }, [])

  async function loadBranches() {
    setLoading(true)
    const { data } = await supabase
      .from('branches')
      .select('*')
      .eq('project_id', project.id)
      .order('name')
    setBranches(data ?? [])
    setLoading(false)
  }

  async function checkActiveTimer() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data } = await supabase
      .from('time_entries')
      .select('id, branch_id, started_at')
      .eq('user_id', user.id)
      .is('ended_at', null)
      .limit(1)
    if (data?.[0]) {
      const entry = data[0]
      setActiveTimerBranchId(entry.branch_id)
      const start = new Date(entry.started_at)
      setTimerStartedAt(start)
      setElapsed(Math.floor((Date.now() - start.getTime()) / 1000))
      intervalRef.current = setInterval(() => {
        setElapsed(Math.floor((Date.now() - start.getTime()) / 1000))
      }, 1000)
    }
  }

  async function startTimer(branchId: string) {
    await supabase.rpc('start_timer', { p_branch_id: branchId })
    const start = new Date()
    setActiveTimerBranchId(branchId)
    setTimerStartedAt(start)
    setElapsed(0)
    intervalRef.current = setInterval(() => {
      setElapsed(Math.floor((Date.now() - start.getTime()) / 1000))
    }, 1000)
  }

  async function stopTimer() {
    await supabase.rpc('stop_timer')
    if (intervalRef.current) clearInterval(intervalRef.current)
    setActiveTimerBranchId(null)
    setTimerStartedAt(null)
    setElapsed(0)
    await loadBranches()
  }

  async function completeBranch(branchId: string) {
    await supabase.from('branches').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', branchId)
    await loadBranches()
  }

  async function reactivateBranch(branchId: string) {
    await supabase.from('branches').update({ status: 'active', completed_at: null }).eq('id', branchId)
    await loadBranches()
  }

  function formatTime(s: number) {
    const h = Math.floor(s / 3600)
    const m = Math.floor((s % 3600) / 60)
    const sec = s % 60
    if (h > 0) return `${h}h ${String(m).padStart(2,'0')}m`
    return `${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`
  }

  return (
    <div className="page">
      <button className="back-btn" onClick={onBack}>← Retour</button>
      <h2>{project.name}</h2>

      {loading ? (
        <p className="muted">Chargement…</p>
      ) : branches.length === 0 ? (
        <p className="muted">Aucune tâche. Créez-en depuis l'app web.</p>
      ) : (
        <div className="branch-list">
          {branches.map(branch => {
            const isActive = activeTimerBranchId === branch.id
            const isDone = branch.status === 'completed'
            return (
              <div key={branch.id} className={`branch-card ${isDone ? 'branch-done' : ''}`}>
                {isDone && (
                  <div className="done-overlay">
                    <span>✓ Terminée</span>
                    <button onClick={() => reactivateBranch(branch.id)}>Reprendre</button>
                  </div>
                )}
                <div className="branch-header">
                  <div className="branch-dot" style={{ background: branch.color ?? '#6366f1' }} />
                  <span className="branch-name">{branch.name}</span>
                  <span className="branch-hours">{branch.allocated_hours}h allouées</span>
                </div>

                {isActive && (
                  <div className="timer-active">
                    <span className="timer-pulse" />
                    <span className="timer-elapsed">{formatTime(elapsed)}</span>
                  </div>
                )}

                <div className="branch-actions">
                  {!isDone && (
                    <>
                      {isActive ? (
                        <button className="btn btn-stop" onClick={stopTimer}>⏹ Stop</button>
                      ) : (
                        <button
                          className="btn btn-start"
                          onClick={() => startTimer(branch.id)}
                          disabled={!!activeTimerBranchId && !isActive}
                        >
                          ▶ Lancer
                        </button>
                      )}
                      <button className="btn btn-done" onClick={() => completeBranch(branch.id)}>
                        ✓ Terminer
                      </button>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
