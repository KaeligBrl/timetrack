import { useEffect, useRef, useState } from 'react'
import { supabase, rpcFetch } from '../lib/supabase'
import type { Branch, Project, BranchAssignment } from '../lib/types'
import { formatSeconds, formatEur, computeBranchStats } from '../lib/types'

interface Props {
  project: Project
  onBack: () => void
  onSelectBranch: (branch: Branch) => void
  currentUserId: string | null
}

interface ProjectMember {
  id: string
  first_name: string | null
  last_name: string | null
  full_name: string | null
  email: string | null
}

interface HistoryRow {
  id: string
  started_at: string
  ended_at: string | null
  duration_seconds: number | null
  branch_name: string
  user_name: string
}

export default function ProjectDetail({ project, onBack, onSelectBranch, currentUserId }: Props) {
  const [branches, setBranches] = useState<Branch[]>([])
  const [members, setMembers] = useState<ProjectMember[]>([])
  const [history, setHistory] = useState<HistoryRow[]>([])
  const [loading, setLoading] = useState(true)
  const [canEdit, setCanEdit] = useState(false)

  // Create branch form
  const [newName, setNewName] = useState('')
  const [newHours, setNewHours] = useState('')
  const [newBudget, setNewBudget] = useState('')
  const [newMemberId, setNewMemberId] = useState('')
  const [creating, setCreating] = useState(false)

  // Members management
  const [addMemberEmail, setAddMemberEmail] = useState('')
  const [addingMember, setAddingMember] = useState(false)
  const [memberError, setMemberError] = useState<string | null>(null)
  const [showMembersSection, setShowMembersSection] = useState(false)

  // Active timers (elapsed per branch)
  const [elapsed, setElapsed] = useState<Record<string, number>>({})
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  useEffect(() => {
    setCanEdit(currentUserId === project.created_by)
    loadAll()
    return () => { if (intervalRef.current) clearInterval(intervalRef.current) }
  }, [project.id])

  useEffect(() => {
    if (intervalRef.current) clearInterval(intervalRef.current)
    const activeBranches = branches.filter(b => b.active_entries.length > 0)
    if (activeBranches.length === 0) return
    const tick = () => {
      const now = Date.now()
      const next: Record<string, number> = {}
      for (const b of activeBranches) {
        const e = b.active_entries[0]
        next[b.id] = Math.floor((now - new Date(e.started_at).getTime()) / 1000)
      }
      setElapsed(next)
    }
    tick()
    intervalRef.current = setInterval(tick, 1000)
  }, [branches])

  async function loadAll() {
    setLoading(true)
    await Promise.all([loadBranches(), loadMembers(), loadHistory()])
    setLoading(false)
  }

  async function loadBranches() {
    const { data } = await supabase
      .from('branches')
      .select(`
        id, name, project_id, allocated_hours, color, budget_ht, status, completed_at,
        time_entries(duration_seconds, ended_at),
        branch_assignments(user_id, profiles(first_name, last_name, full_name)),
        active_entries:time_entries(id, started_at, user_id, ended_at)
      `)
      .eq('project_id', project.id)
      .order('name')
    if (!data) return

    const mapped = data.map((b: Record<string, unknown>) => {
      const allEntries = (b.time_entries as Array<{ duration_seconds: number | null; ended_at: string | null }> | null) ?? []
      const logged_seconds = allEntries
        .filter(e => e.ended_at !== null)
        .reduce((sum, e) => sum + (e.duration_seconds ?? 0), 0)
      return {
        id: b.id as string,
        name: b.name as string,
        project_id: b.project_id as string,
        allocated_hours: b.allocated_hours as number,
        color: b.color as string | null,
        budget_ht: b.budget_ht as number | null,
        status: b.status as string,
        completed_at: b.completed_at as string | null,
        logged_seconds,
        branch_assignments: (b.branch_assignments as BranchAssignment[]) ?? [],
        active_entries: (b.active_entries as Array<{ id: string; started_at: string; user_id: string; ended_at: string | null }> | null)?.filter(e => e.started_at && e.ended_at === null) ?? [],
      }
    })
    setBranches(mapped)
  }

  async function loadMembers() {
    const { data } = await supabase
      .from('project_members')
      .select('user_id, profiles(id, first_name, last_name, full_name, email)')
      .eq('project_id', project.id)
    if (!data) return
    const mapped = data.map((m: Record<string, unknown>) => {
      const p = m.profiles as Record<string, unknown> | null
      return {
        id: m.user_id as string,
        first_name: p?.first_name as string | null,
        last_name: p?.last_name as string | null,
        full_name: p?.full_name as string | null,
        email: p?.email as string | null,
      }
    })
    setMembers(mapped)
  }

  async function loadHistory() {
    const { data } = await supabase
      .from('time_entries')
      .select('id, started_at, ended_at, duration_seconds, branches(name), profiles(full_name, email)')
      .eq('branches.project_id', project.id)
      .not('ended_at', 'is', null)
      .order('started_at', { ascending: false })
      .limit(100)
    if (!data) return
    const rows = data
      .filter((e: Record<string, unknown>) => e.branches !== null)
      .map((e: Record<string, unknown>) => {
        const b = e.branches as Record<string, unknown> | null
        const p = e.profiles as Record<string, unknown> | null
        return {
          id: e.id as string,
          started_at: e.started_at as string,
          ended_at: e.ended_at as string | null,
          duration_seconds: e.duration_seconds as number | null,
          branch_name: b?.name as string ?? '—',
          user_name: (p?.full_name as string | null) ?? (p?.email as string | null) ?? '—',
        }
      })
    setHistory(rows)
  }

  async function startTimer(branchId: string) {
    await supabase.rpc('start_timer', { p_branch_id: branchId })
    await loadBranches()
  }

  async function pauseTimer() {
    await supabase.rpc('pause_timer')
    await loadBranches()
  }

  async function resumeTimer(branchId: string) {
    await supabase.rpc('resume_timer', { p_branch_id: branchId })
    await loadBranches()
  }

  async function stopTimer() {
    await supabase.rpc('stop_timer')
    await loadBranches()
    await loadHistory()
  }

  async function saveManualEntry(branchId: string, hours: string, minutes: string, date: string, _userId: string) {
    const totalSeconds = (parseFloat(hours) || 0) * 3600 + (parseFloat(minutes) || 0) * 60
    if (totalSeconds <= 0) return
    const start = new Date(`${date}T09:00:00`)
    const end = new Date(start.getTime() + totalSeconds * 1000)
    try {
      await rpcFetch('create_manual_time_entry', {
        p_branch_id: branchId,
        p_started_at: start.toISOString(),
        p_ended_at: end.toISOString(),
      })
    } catch (e) {
      console.error('[saveManualEntry]', e)
      alert(`Erreur saisie manuelle : ${e}`)
      return
    }
    await loadBranches()
    await loadHistory()
  }

  async function completeBranch(branchId: string) {
    await supabase.from('branches').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', branchId)
    await loadBranches()
  }

  async function reactivateBranch(branchId: string) {
    await supabase.from('branches').update({ status: 'active', completed_at: null }).eq('id', branchId)
    await loadBranches()
  }

  async function completeProject() {
    await supabase.from('projects').update({ status: 'completed', completed_at: new Date().toISOString() }).eq('id', project.id)
    onBack()
  }

  async function reactivateProject() {
    await supabase.from('projects').update({ status: 'active', completed_at: null }).eq('id', project.id)
    onBack()
  }

  async function deleteProject() {
    if (!confirm('Supprimer ce projet ? Cette action est irréversible.')) return
    await supabase.from('projects').delete().eq('id', project.id)
    onBack()
  }

  async function addMemberByEmail(e: React.FormEvent) {
    e.preventDefault()
    setMemberError(null)
    setAddingMember(true)
    const email = addMemberEmail.trim().toLowerCase()
    const { data: profile } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', email)
      .single()
    if (!profile) {
      setMemberError('Aucun utilisateur trouvé avec cet email.')
      setAddingMember(false)
      return
    }
    const { error } = await supabase
      .from('project_members')
      .insert({ project_id: project.id, user_id: profile.id })
    if (error) {
      setMemberError('Ce membre est déjà dans le projet.')
    } else {
      setAddMemberEmail('')
      await loadMembers()
    }
    setAddingMember(false)
  }

  async function removeMember(userId: string) {
    await supabase.from('project_members').delete().eq('project_id', project.id).eq('user_id', userId)
    await loadMembers()
  }

  async function assignMemberToBranch(branchId: string, userId: string) {
    await supabase.from('branch_assignments').upsert({ branch_id: branchId, user_id: userId })
    await loadBranches()
  }

  async function unassignMemberFromBranch(branchId: string, userId: string) {
    await supabase.from('branch_assignments').delete().eq('branch_id', branchId).eq('user_id', userId)
    await loadBranches()
  }

  async function createBranch(e: React.FormEvent) {
    e.preventDefault()
    if (!newName || !newHours || !newMemberId) return
    setCreating(true)
    const { data: branch } = await supabase
      .from('branches')
      .insert({
        project_id: project.id,
        name: newName,
        allocated_hours: parseFloat(newHours),
        budget_ht: newBudget ? parseFloat(newBudget) : null,
      })
      .select('id')
      .single()
    if (branch) {
      await supabase.from('branch_assignments').insert({ branch_id: branch.id, user_id: newMemberId })
    }
    setNewName('')
    setNewHours('')
    setNewBudget('')
    setNewMemberId('')
    setCreating(false)
    await loadBranches()
  }

  function memberName(m: ProjectMember) {
    return [m.first_name, m.last_name].filter(Boolean).join(' ') || m.full_name || m.email || 'Utilisateur'
  }

  const totalLoggedSeconds = branches.reduce((sum, b) => sum + b.logged_seconds, 0)
  const totalAllocatedSeconds = branches.reduce((sum, b) => sum + b.allocated_hours * 3600, 0)
  const totalBudgetHt = branches.reduce((sum, b) => sum + (b.budget_ht ?? 0), 0)
  const overallPct = totalAllocatedSeconds > 0
    ? Math.round((totalLoggedSeconds / totalAllocatedSeconds) * 100)
    : 0

  return (
    <div className="page">
      <button className="back-btn" onClick={onBack}>← Projets</button>

      <div className="page-header">
        <div>
          <h2>{project.name}</h2>
          <p className="muted">{branches.length} {branches.length === 1 ? 'tâche' : 'tâches'}</p>
        </div>
        {canEdit && (
          <div className="page-actions">
            {project.status === 'active' ? (
              <button className="btn btn-outline-green" onClick={completeProject}>✓ Terminer</button>
            ) : (
              <button className="btn btn-outline" onClick={reactivateProject}>↺ Réactiver</button>
            )}
            <button className="btn btn-outline-red" onClick={deleteProject}>Supprimer</button>
          </div>
        )}
      </div>

      {/* Projet terminé banner */}
      {project.status === 'completed' && (
        <div className="banner-green">
          <p className="banner-title">✓ Projet terminé{project.completed_at && ` le ${new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date(project.completed_at))}`}</p>
          <div className="banner-stats">
            <div><p className="stat-label">Alloué</p><p className="stat-value">{formatSeconds(totalAllocatedSeconds)}</p></div>
            <div><p className="stat-label">Réel</p><p className="stat-value">{formatSeconds(totalLoggedSeconds)}</p></div>
          </div>
        </div>
      )}

      {/* Budget global */}
      {branches.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Vue d'ensemble</h3>
          </div>
          <div className="card-body">
            <div className="stats-row">
              <div className="stat-item">
                <p className="stat-label">Alloué</p>
                <p className="stat-value mono">{formatSeconds(totalAllocatedSeconds)}</p>
              </div>
              <div className="stat-item">
                <p className="stat-label">Consommé</p>
                <p className="stat-value mono">{formatSeconds(totalLoggedSeconds)}</p>
              </div>
              <div className="stat-item">
                <p className="stat-label">Restant</p>
                <p className="stat-value mono">{formatSeconds(Math.max(0, totalAllocatedSeconds - totalLoggedSeconds))}</p>
              </div>
              {totalBudgetHt > 0 && (
                <div className="stat-item">
                  <p className="stat-label">Budget HT</p>
                  <p className="stat-value mono">{formatEur(totalBudgetHt)}</p>
                </div>
              )}
            </div>
            <div className="progress-bar-wrap">
              <div className="progress-track">
                <div className={`progress-fill ${overallPct > 100 ? 'progress-over' : ''}`} style={{ width: `${Math.min(overallPct, 100)}%` }} />
              </div>
              <span className="progress-label">{overallPct}% consommé</span>
            </div>
          </div>
        </div>
      )}

      {/* Tâches */}
      {loading ? (
        <p className="muted">Chargement…</p>
      ) : (
        <section>
          {branches.length > 0 && <h3 className="section-title">Tâches</h3>}
          <div className="branch-grid">
            {branches.map(branch => (
              <BranchCard
                key={branch.id}
                branch={branch}
                elapsed={elapsed[branch.id] ?? 0}
                canEdit={canEdit}
                currentUserId={currentUserId}
                onStart={() => startTimer(branch.id)}
                onStop={stopTimer}
                onPause={pauseTimer}
                onResume={() => resumeTimer(branch.id)}
                onComplete={() => completeBranch(branch.id)}
                onReactivate={() => reactivateBranch(branch.id)}
                onDetail={() => onSelectBranch(branch)}
                onManualSave={(h, m, d) => currentUserId ? saveManualEntry(branch.id, h, m, d, currentUserId) : Promise.resolve()}
              />
            ))}
          </div>
        </section>
      )}

      {/* Créer une tâche */}
      {canEdit && (
        <div className="card">
          <div className="card-header"><h3 className="card-title">Nouvelle tâche</h3></div>
          <div className="card-body">
            <form onSubmit={createBranch} className="form-col">
              <input className="field-input" placeholder="Nom de la tâche" value={newName} onChange={e => setNewName(e.target.value)} required />
              <input className="field-input" type="number" min="0" step="0.5" placeholder="Heures allouées" value={newHours} onChange={e => setNewHours(e.target.value)} required />
              <input className="field-input" type="number" min="0" step="0.01" placeholder="Budget HT (€) — optionnel" value={newBudget} onChange={e => setNewBudget(e.target.value)} />
              <select className="field-select" value={newMemberId} onChange={e => setNewMemberId(e.target.value)} required>
                <option value="">Sélectionner un membre…</option>
                {members.map(m => <option key={m.id} value={m.id}>{memberName(m)}</option>)}
              </select>
              <button className="btn btn-primary" type="submit" disabled={creating}>{creating ? 'Création…' : 'Créer la tâche'}</button>
            </form>
          </div>
        </div>
      )}

      {/* Membres */}
      {canEdit && (
        <section>
          <div className="section-header" style={{ cursor: 'pointer' }} onClick={() => setShowMembersSection(!showMembersSection)}>
            <h3 className="section-title">Membres ({members.length})</h3>
            <span style={{ color: 'var(--muted)', fontSize: 12 }}>{showMembersSection ? '▲' : '▼'}</span>
          </div>
          {showMembersSection && (
            <div className="card">
              <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {/* Liste des membres */}
                {members.length === 0 ? (
                  <p className="muted-xs">Aucun membre dans ce projet.</p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {members.map(m => (
                      <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 0', borderBottom: '1px solid var(--border)' }}>
                        <div style={{ width: 32, height: 32, borderRadius: '50%', background: 'var(--accent)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700, color: '#fff', flexShrink: 0 }}>
                          {(memberName(m))[0]?.toUpperCase() ?? '?'}
                        </div>
                        <div style={{ flex: 1 }}>
                          <p style={{ fontSize: 13, fontWeight: 600 }}>{memberName(m)}</p>
                          <p className="muted-xs">{m.email}</p>
                        </div>
                        {/* Assignation aux tâches */}
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          {branches.filter(b => b.status === 'active').map(b => {
                            const isAssigned = b.branch_assignments.some(a => a.user_id === m.id)
                            return (
                              <button
                                key={b.id}
                                className={`btn btn-xs ${isAssigned ? 'btn-primary' : 'btn-outline'}`}
                                style={{ fontSize: 10, padding: '2px 6px' }}
                                onClick={() => isAssigned ? unassignMemberFromBranch(b.id, m.id) : assignMemberToBranch(b.id, m.id)}
                                title={isAssigned ? `Retirer de "${b.name}"` : `Assigner à "${b.name}"`}
                              >
                                {b.name}
                              </button>
                            )
                          })}
                        </div>
                        {m.id !== project.created_by && (
                          <button className="btn btn-xs btn-outline-red" onClick={() => removeMember(m.id)} title="Retirer du projet">✕</button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                {/* Ajouter un membre */}
                <form onSubmit={addMemberByEmail} style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <label className="form-label">Email du membre
                      <input
                        className="field-input"
                        type="email"
                        placeholder="prenom@exemple.com"
                        value={addMemberEmail}
                        onChange={e => { setAddMemberEmail(e.target.value); setMemberError(null) }}
                        required
                      />
                    </label>
                  </div>
                  <button className="btn btn-primary" type="submit" disabled={addingMember}>
                    {addingMember ? '…' : '+ Ajouter'}
                  </button>
                </form>
                {memberError && <p style={{ color: 'var(--red)', fontSize: 12 }}>{memberError}</p>}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Historique */}
      {history.length > 0 && (
        <section>
          <h3 className="section-title">Historique</h3>
          <div className="history-card">
            {history.map(e => (
              <div key={e.id} className="history-row">
                <div className="history-info">
                  <p className="history-task">{e.branch_name}</p>
                  <p className="history-meta">
                    {e.user_name} · {new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'short' }).format(new Date(e.started_at))}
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

function BranchCard({
  branch, elapsed, canEdit, currentUserId: _currentUserId, onStart, onStop, onPause, onResume: _onResume,
  onComplete, onReactivate, onDetail, onManualSave
}: {
  branch: Branch
  elapsed: number
  canEdit: boolean
  currentUserId: string | null
  onStart: () => void
  onStop: () => void
  onPause: () => void
  onResume: () => void
  onComplete: () => void
  onReactivate: () => void
  onDetail: () => void
  onManualSave: (h: string, m: string, d: string) => Promise<void>
}) {
  const [showManual, setShowManual] = useState(false)
  const [manualHours, setManualHours] = useState('0')
  const [manualMinutes, setManualMinutes] = useState('0')
  const [manualDate, setManualDate] = useState(new Date().toISOString().split('T')[0])
  const [savingManual, setSavingManual] = useState(false)

  const { consumed_pct, remaining_seconds } = computeBranchStats(branch)
  const isActive = branch.active_entries.length > 0
  const isDone = branch.status === 'completed'

  const ht = branch.budget_ht ?? 0
  const loggedH = branch.logged_seconds / 3600
  const allocatedH = branch.allocated_hours
  const tauxCible = allocatedH > 0 && ht > 0 ? ht / allocatedH : 0
  const tauxEffectif = ht > 0 && loggedH > 0 ? ht / loggedH : null
  const tauxEffectifBetter = tauxEffectif !== null && tauxCible > 0 && tauxEffectif > tauxCible
  const hasRenta = tauxCible > 0 && loggedH > 0 && ht > 0
  const coutReel = tauxCible * loggedH
  const marge = ht - coutReel
  const rentaPct = hasRenta ? Math.round((marge / ht) * 100) : 0
  const isOver = hasRenta && coutReel > ht
  const barPct = hasRenta ? Math.min((coutReel / ht) * 100, 100) : 0
  const barWidth = Math.min(consumed_pct, 100)

  const assignees = branch.branch_assignments
    .map(a => [a.profiles?.first_name, a.profiles?.last_name].filter(Boolean).join(' ') || a.profiles?.full_name || a.user_id)

  return (
    <div className={`branch-card${isDone ? ' branch-done' : ''}`}>
      {isDone && (
        <div className="done-overlay">
          <span>✓ Terminée</span>
          <button onClick={onReactivate}>Reprendre</button>
        </div>
      )}

      <div className="branch-header">
        {branch.color && <span className="branch-dot" style={{ background: branch.color }} />}
        <span className="branch-name">{branch.name}</span>
        <button className="detail-link" onClick={onDetail}>Détails →</button>
      </div>

      {/* Progress heures */}
      <div className="progress-sm-wrap">
        <div className="progress-sm-labels">
          <span>{consumed_pct}% consommé</span>
          <span className="mono">{formatSeconds(remaining_seconds)} restant</span>
        </div>
        <div className="progress-track-sm">
          <div className={`progress-fill-sm${consumed_pct > 100 ? ' progress-over' : ''}`} style={{ width: `${barWidth}%` }} />
        </div>
      </div>

      {/* Budget */}
      {ht > 0 && (
        <div className="budget-section">
          <div className="budget-row">
            <div><p className="stat-mini-label">HT</p><p className="stat-mini">{formatEur(ht)}</p></div>
            <div><p className="stat-mini-label">TTC</p><p className="stat-mini muted">{formatEur(ht * 1.2)}</p></div>
            {tauxEffectif !== null && (
              <div>
                <p className="stat-mini-label">Taux effectif</p>
                <p className={`stat-mini ${tauxEffectifBetter ? 'text-green' : 'text-red'}`}>{formatEur(tauxEffectif)}/h</p>
              </div>
            )}
          </div>
          {hasRenta && (
            <div className="renta-wrap">
              <div className="renta-labels">
                <span className="muted-xs">Rentabilité</span>
                <span className={`renta-val ${isOver ? 'text-red' : 'text-green'}`}>
                  {isOver ? '−' : '+'}{formatEur(Math.abs(marge))} ({isOver ? '−' : '+'}{Math.abs(rentaPct)}%)
                </span>
              </div>
              <div className="progress-track-sm">
                <div className={`progress-fill-sm ${isOver ? 'progress-over' : 'progress-green'}`} style={{ width: `${barPct}%` }} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Assignés */}
      {assignees.length > 0 ? (
        <p className="assignees">{assignees.join(', ')}</p>
      ) : (
        <p className="assignees muted-xs">Aucun membre assigné</p>
      )}

      {/* Timer */}
      {!isDone && (
        <div className="branch-actions">
          {isActive ? (
            <>
              <p className="timer-running">● En cours · {formatSeconds(elapsed)}</p>
              <div className="btn-row">
                <button className="btn btn-sm btn-outline" onClick={onPause}>⏸ Pause</button>
                <button className="btn btn-sm btn-outline-red" onClick={onStop}>■ Arrêter</button>
              </div>
            </>
          ) : (
            <div className="btn-row">
              <button className="btn btn-sm btn-outline-primary" onClick={onStart}>▶ Lancer</button>
              <button className="btn btn-sm btn-outline" onClick={() => setShowManual(!showManual)}>+ Manuel</button>
              {canEdit && <button className="btn btn-sm btn-outline-green" onClick={onComplete}>✓ Terminer</button>}
            </div>
          )}
        </div>
      )}

      {/* Saisie manuelle */}
      {showManual && !isDone && (
        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <label className="form-label" style={{ flex: 1 }}>H
              <input className="field-input" type="number" min="0" value={manualHours} onChange={e => setManualHours(e.target.value)} />
            </label>
            <label className="form-label" style={{ flex: 1 }}>Min
              <input className="field-input" type="number" min="0" max="59" value={manualMinutes} onChange={e => setManualMinutes(e.target.value)} />
            </label>
            <label className="form-label" style={{ flex: 2 }}>Date
              <input className="field-input" type="date" value={manualDate} onChange={e => setManualDate(e.target.value)} />
            </label>
          </div>
          <div className="btn-row">
            <button className="btn btn-sm btn-primary" disabled={savingManual} onClick={async () => {
              setSavingManual(true)
              await onManualSave(manualHours, manualMinutes, manualDate)
              setSavingManual(false)
              setShowManual(false)
              setManualHours('0'); setManualMinutes('0')
            }}>{savingManual ? '…' : 'Ajouter'}</button>
            <button className="btn btn-sm btn-outline" onClick={() => setShowManual(false)}>Annuler</button>
          </div>
        </div>
      )}
    </div>
  )
}
