import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import type { Branch } from '../lib/types'
import { formatSeconds, formatEur, computeBranchStats } from '../lib/types'

interface Props {
  branch: Branch
  projectName: string
  projectId: string
  onBack: () => void
  currentUserId: string | null
  projectCreatedBy: string
}

interface MemberRow {
  id: string
  first_name: string | null
  last_name: string | null
  full_name: string | null
  email: string | null
}

interface EntryRow {
  id: string
  started_at: string
  ended_at: string | null
  duration_seconds: number | null
  user_name: string
}

export default function TacheDetail({ branch, projectName, projectId, onBack, currentUserId, projectCreatedBy }: Props) {
  const [entries, setEntries] = useState<EntryRow[]>([])
  const [loggedSeconds, setLoggedSeconds] = useState(branch.logged_seconds)
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [editName, setEditName] = useState(branch.name)
  const [editHours, setEditHours] = useState(String(branch.allocated_hours))
  const [editBudget, setEditBudget] = useState(branch.budget_ht?.toString() ?? '')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const canEdit = currentUserId === projectCreatedBy

  // Members assignment
  const [projectMembers, setProjectMembers] = useState<MemberRow[]>([])
  const [assignedIds, setAssignedIds] = useState<string[]>([])

  useEffect(() => {
    loadEntries()
    loadMembersAndAssignments()
  }, [branch.id])

  async function loadEntries() {
    setLoading(true)
    const { data } = await supabase
      .from('time_entries')
      .select('id, started_at, ended_at, duration_seconds, profiles(full_name, email)')
      .eq('branch_id', branch.id)
      .not('ended_at', 'is', null)
      .order('started_at', { ascending: false })
    if (data) {
      const rows = data.map((e: Record<string, unknown>) => {
        const p = e.profiles as Record<string, unknown> | null
        return {
          id: e.id as string,
          started_at: e.started_at as string,
          ended_at: e.ended_at as string | null,
          duration_seconds: e.duration_seconds as number | null,
          user_name: (p?.full_name as string | null) ?? (p?.email as string | null) ?? '—',
        }
      })
      setEntries(rows)
      setLoggedSeconds(rows.reduce((s, e) => s + (e.duration_seconds ?? 0), 0))
    }
    setLoading(false)
  }

  async function deleteEntry(id: string) {
    if (!confirm('Supprimer cette entrée ?')) return
    await supabase.from('time_entries').delete().eq('id', id)
    await loadEntries()
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    await supabase.from('branches').update({
      name: editName,
      allocated_hours: parseFloat(editHours),
      budget_ht: editBudget ? parseFloat(editBudget) : null,
    }).eq('id', branch.id)
    setSaving(false)
    setEditing(false)
    // refresh parent would need a callback; for now just update local display
    branch.name = editName
    branch.allocated_hours = parseFloat(editHours)
    branch.budget_ht = editBudget ? parseFloat(editBudget) : null
  }

  async function deleteBranch() {
    if (!confirm('Supprimer cette tâche ? Cette action est irréversible.')) return
    setDeleting(true)
    await supabase.from('branches').delete().eq('id', branch.id)
    onBack()
  }

  async function reactivate() {
    await supabase.from('branches').update({ status: 'active', completed_at: null }).eq('id', branch.id)
    branch.status = 'active'
    branch.completed_at = null
  }

  async function loadMembersAndAssignments() {
    const [{ data: pm }, { data: ba }] = await Promise.all([
      supabase.from('project_members').select('user_id, profiles(id, first_name, last_name, full_name, email)').eq('project_id', projectId),
      supabase.from('branch_assignments').select('user_id').eq('branch_id', branch.id),
    ])
    if (pm) {
      setProjectMembers(pm.map((m: Record<string, unknown>) => {
        const p = m.profiles as Record<string, unknown> | null
        return { id: m.user_id as string, first_name: p?.first_name as string | null, last_name: p?.last_name as string | null, full_name: p?.full_name as string | null, email: p?.email as string | null }
      }))
    }
    if (ba) setAssignedIds(ba.map((a: Record<string, unknown>) => a.user_id as string))
  }

  async function toggleAssignment(userId: string) {
    if (assignedIds.includes(userId)) {
      await supabase.from('branch_assignments').delete().eq('branch_id', branch.id).eq('user_id', userId)
      setAssignedIds(prev => prev.filter(id => id !== userId))
    } else {
      await supabase.from('branch_assignments').upsert({ branch_id: branch.id, user_id: userId })
      setAssignedIds(prev => [...prev, userId])
    }
  }

  function memberName(m: MemberRow) {
    return [m.first_name, m.last_name].filter(Boolean).join(' ') || m.full_name || m.email || 'Utilisateur'
  }

  const { consumed_pct, remaining_seconds } = computeBranchStats({ allocated_hours: branch.allocated_hours, logged_seconds: loggedSeconds })
  const ht = branch.budget_ht ?? 0
  const fmt = (d: Date) => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

  return (
    <div className="page">
      <button className="back-btn" onClick={onBack}>← {projectName}</button>
      <div className="page-header">
        <div>
          <h2>{branch.name}</h2>
          <p className="muted">Tâche · {projectName}</p>
        </div>
      </div>

      {/* Statut terminée */}
      {branch.status === 'completed' && (
        <div className="banner-green">
          <p className="banner-title">
            ✓ Tâche terminée
            {branch.completed_at && ` le ${new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }).format(new Date(branch.completed_at))}`}
          </p>
          {canEdit && <button className="btn btn-outline-green" onClick={reactivate}>Réactiver</button>}
        </div>
      )}

      {/* Budget card */}
      <div className="card">
        <div className="card-header"><h3 className="card-title">Budget</h3></div>
        <div className="card-body">
          <div className="budget-detail-rows">
            <div className="budget-detail-row"><span className="muted">Heures allouées</span><span className="mono">{branch.allocated_hours}h</span></div>
            <div className="budget-detail-row"><span className="muted">Consommé</span><span className="mono">{formatSeconds(loggedSeconds)}</span></div>
            <div className="budget-detail-row"><span className="muted">Restant</span><span className="mono">{formatSeconds(remaining_seconds)}</span></div>
            {ht > 0 && <>
              <div className="budget-detail-row"><span className="muted">Budget HT</span><span className="mono">{formatEur(ht)}</span></div>
              <div className="budget-detail-row"><span className="muted">Budget TTC</span><span className="mono muted">{formatEur(ht * 1.2)}</span></div>
            </>}
          </div>
          <div className="progress-track" style={{ marginTop: 10 }}>
            <div className={`progress-fill${consumed_pct > 100 ? ' progress-over' : ''}`} style={{ width: `${Math.min(consumed_pct, 100)}%` }} />
          </div>
          <p className="muted-xs" style={{ marginTop: 4 }}>{consumed_pct}% consommé</p>
        </div>
      </div>

      {/* Modifier */}
      {canEdit && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">Modifier la tâche</h3>
            {!editing && <button className="link-btn" onClick={() => setEditing(true)}>Modifier</button>}
          </div>
          {editing && (
            <div className="card-body">
              <form onSubmit={saveEdit} className="form-col">
                <label className="form-label">Nom<input className="field-input" value={editName} onChange={e => setEditName(e.target.value)} required /></label>
                <label className="form-label">Heures allouées<input className="field-input" type="number" min="0" step="0.5" value={editHours} onChange={e => setEditHours(e.target.value)} required /></label>
                <label className="form-label">Budget HT (€)<input className="field-input" type="number" min="0" step="0.01" value={editBudget} onChange={e => setEditBudget(e.target.value)} /></label>
                <div className="btn-row">
                  <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button>
                  <button className="btn btn-outline" type="button" onClick={() => setEditing(false)}>Annuler</button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Membres assignés */}
      {canEdit && projectMembers.length > 0 && (
        <div className="card">
          <div className="card-header"><h3 className="card-title">Membres assignés</h3></div>
          <div className="card-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {projectMembers.map(m => {
              const isAssigned = assignedIds.includes(m.id)
              return (
                <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div style={{ width: 28, height: 28, borderRadius: '50%', background: isAssigned ? 'var(--accent)' : 'var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 700, color: isAssigned ? '#fff' : 'var(--muted)', flexShrink: 0 }}>
                    {memberName(m)[0]?.toUpperCase() ?? '?'}
                  </div>
                  <span style={{ flex: 1, fontSize: 13, fontWeight: isAssigned ? 600 : 400 }}>{memberName(m)}</span>
                  <button
                    className={`btn btn-xs ${isAssigned ? 'btn-outline-red' : 'btn-outline-primary'}`}
                    onClick={() => toggleAssignment(m.id)}
                  >
                    {isAssigned ? 'Retirer' : 'Assigner'}
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Activités */}
      {loading ? <p className="muted">Chargement…</p> : entries.length > 0 && (
        <section>
          <h3 className="section-title">Activités ({entries.length})</h3>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Début</th>
                  <th>Fin</th>
                  <th>Membre</th>
                  <th className="right">Durée</th>
                  {canEdit && <th />}
                </tr>
              </thead>
              <tbody>
                {entries.map(e => {
                  const start = new Date(e.started_at)
                  const end = e.ended_at ? new Date(e.ended_at) : null
                  return (
                    <tr key={e.id}>
                      <td className="muted">{start.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}</td>
                      <td className="mono">{fmt(start)}</td>
                      <td className="mono">{end ? fmt(end) : '—'}</td>
                      <td>{e.user_name}</td>
                      <td className="mono right">{formatSeconds(e.duration_seconds ?? 0)}</td>
                      {canEdit && <td><button className="link-btn-red" onClick={() => deleteEntry(e.id)}>Suppr.</button></td>}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Zone dangereuse */}
      {canEdit && (
        <div className="card card-danger">
          <div className="card-header"><h3 className="card-title text-red">Zone dangereuse</h3></div>
          <div className="card-body">
            <p className="muted" style={{ marginBottom: 12 }}>La suppression est définitive et supprime aussi tout l'historique de temps lié à cette tâche.</p>
            <button className="btn btn-danger" onClick={deleteBranch} disabled={deleting}>{deleting ? '…' : 'Supprimer la tâche'}</button>
          </div>
        </div>
      )}
    </div>
  )
}
