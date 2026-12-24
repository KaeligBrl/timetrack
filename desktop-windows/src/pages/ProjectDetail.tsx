import AiLink from '../components/AiLink'
import AiLive from '../components/AiLive'
import { dueInfo } from '../lib/due'
import { WEB_URL } from '../lib/config'
import { HOURS_PER_DAY, daysHoursToHours } from '../lib/days'
import { useCallback, useEffect, useState } from 'react'
import * as api from '../lib/api'
import { useTimer } from '../lib/timer'
import EntryNote from '../components/EntryNote'
import type { Branch, Member, Project, ProjectTimeSummary } from '../lib/types'
import {
  assigneeName, consumedPct, combineDateTime, displayName, formatDuration, formatElapsed, formatEur,
  manualEntryError, parseNum, toDateInput,
} from '../lib/types'
import ActivityCalendar from '../components/ActivityCalendar'
import BranchDetailModal from '../components/BranchDetailModal'
import BranchHistory from '../components/BranchHistory'
import BranchFiles from '../components/BranchFiles'
import { getFocus, setFocus } from '../lib/focus'
import BranchNotes from '../components/BranchNotes'
import CommentThread from '../components/CommentThread'
import { exportProjectPdf } from '../lib/pdf'
import { Avatar, BudgetBar, Card, ColorPalette, ConfirmDialog, Field, Modal, SectionLabel, StatusBadge } from '../components/ui'

interface Props {
  project: Project
  onExit: () => void
}

export default function ProjectDetail({ project, onExit }: Props) {
  const { version } = useTimer()
  const [branches, setBranches] = useState<Branch[]>([])
  const [projetsFilter, setProjetsFilter] = useState<'en-cours' | 'termines'>('en-cours')
  const [members, setMembers] = useState<Member[]>([])
  const [allUsers, setAllUsers] = useState<Member[]>([])
  const [taux, setTaux] = useState<number | null>(null)
  const [summary, setSummary] = useState<ProjectTimeSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<'complete' | 'reactivate' | 'delete' | null>(null)
  const [busy, setBusy] = useState(false)
  const [showEdit, setShowEdit] = useState(false)
  const [detailBranch, setDetailBranch] = useState<Branch | null>(null)
  // Arrivée depuis une notification : ouvre la fiche de la tâche concernée
  useEffect(() => {
    const open = () => { const f = getFocus(); const b = f && branches.find(x => x.id === f.branchId); if (b) { setDetailBranch(b); if (!f.commentId) setFocus(null) } }
    open()
    window.addEventListener('tt-focus', open)
    return () => window.removeEventListener('tt-focus', open)
  }, [branches])
  const [exporting, setExporting] = useState(false)
  const [exportedPath, setExportedPath] = useState<string | null>(null)

  async function exportPdf() {
    setExporting(true)
    setError(null)
    setExportedPath(null)
    try {
      const entries = await api.getProjectEntries(project.id)
      const path = await exportProjectPdf({ project, branches, entries, taux })
      if (path) setExportedPath(path)
    } catch (e) {
      setError(`Export PDF impossible : ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setExporting(false)
    }
  }

  const load = useCallback(async () => {
    try {
      const [b, m, u, prefs] = await Promise.all([
        api.getBranchesWithStats(project.id),
        api.getProjectMembers(project.id),
        api.getAllUsers().catch(() => [] as Member[]),
        api.getPreferences(),
      ])
      setBranches(b)
      setMembers(m)
      setAllUsers(u)
      setTaux(prefs.taux_horaire)
      if (project.status === 'completed') setSummary(await api.getProjectTimeSummary(project.id).catch(() => null))
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [project.id, project.status])

  useEffect(() => { load() }, [load, version])

  async function runAction(kind: 'complete' | 'reactivate' | 'delete') {
    setConfirm(null)
    setBusy(true)
    setError(null)
    try {
      if (kind === 'complete') await api.completeProject(project.id)
      else if (kind === 'reactivate') await api.reactivateProject(project.id)
      else await api.deleteProject(project.id)
      onExit()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  const totalAllocated = branches.reduce((s, b) => s + b.allocated_hours * 3600, 0)
  const totalLogged = branches.reduce((s, b) => s + b.logged_seconds, 0)
  const totalPct = totalAllocated > 0 ? Math.min(100, Math.floor((totalLogged / totalAllocated) * 100)) : 0

  return (
    <div className="page">
      <div className="page-head">
        <div className="stack6">
          <SectionLabel>Client</SectionLabel>
          <h1>{project.name}</h1>
          <div className="row gap8">
            {project.status === 'completed' ? <StatusBadge label="Terminé" tone="blue" /> : <StatusBadge label="En cours" />}
            <span className="muted small">{branches.length} projet{branches.length === 1 ? '' : 's'}</span>
          </div>
        </div>
        <div className="row gap8 wrap">
          {project.status === 'completed' ? (
            <>
              <button className="btn btn-accent" disabled={exporting || loading} onClick={exportPdf}>{exporting ? 'Export…' : '⤓ Exporter en PDF'}</button>
              <button className="btn btn-bordered tint-blue" disabled={busy} onClick={() => setConfirm('reactivate')}>↺ Remettre en cours</button>
            </>
          ) : (
            <button className="btn btn-bordered tint-green" disabled={busy} onClick={() => setConfirm('complete')}>✓ Terminer</button>
          )}
          <button className="btn btn-bordered" onClick={() => setShowEdit(true)}>✎ Modifier</button>
          <button className="btn btn-bordered tint-red" onClick={() => setConfirm('delete')}>🗑 Supprimer</button>
        </div>
      </div>
      {error && <p className="error">{error}</p>}
      {exportedPath && <p className="small text-green">PDF enregistré : {exportedPath}</p>}

      <ProjectClientBar project={project} />

      {!project.no_budget && <ProjectBudgetSection branches={branches} taux={taux} />}

      <Card>
        <div className="stack16">
          <div className="row align-start">
            <div className="stack4">
              <SectionLabel>Temps total</SectionLabel>
              <div className="row baseline gap6">
                <span className="big-number">{formatDuration(totalLogged)}</span>
                {!project.no_budget && <span className="muted medium">/ {formatDuration(totalAllocated)}</span>}
              </div>
            </div>
            <div className="spacer" />
            {!project.no_budget && <div className="stack2 align-end">
              <span className="pct-number">{totalPct}%</span>
              <span className="muted tiny-11">consommé · {formatDuration(Math.max(0, totalAllocated - totalLogged))} restantes</span>
            </div>}
          </div>
          {!project.no_budget && <BudgetBar pct={totalPct} height={9} />}
          {summary && (
            <>
              <div className="divider" />
              <div className="row">
                <div className="stack2"><span className="mini-label">Alloué</span><strong>{formatDuration(summary.allocated_seconds)}</strong></div>
                <div className="spacer" />
                <div className="stack2 align-center"><span className="mini-label">Réel</span><strong>{formatDuration(summary.actual_seconds)}</strong></div>
                <div className="spacer" />
                <div className="stack2 align-end">
                  <span className="mini-label">Delta</span>
                  <strong className={summary.delta_seconds >= 0 ? 'text-green' : 'text-red'}>
                    {summary.delta_seconds >= 0 ? '+' : '-'}{formatDuration(Math.abs(summary.delta_seconds))}
                  </strong>
                </div>
              </div>
            </>
          )}
        </div>
      </Card>

      {(members.length > 0 || allUsers.length > 0) && (
        <MembersSection projectId={project.id} members={members} allUsers={allUsers} onChanged={load} />
      )}

      {!loading && branches.length === 0 && (
        <div className="warning">⚠ Ce client n'a pas encore de projet. Créez-en un ci-dessous.</div>
      )}

      {branches.length > 0 && (
        <section className="stack12">
          <div className="row gap8 wrap">
            <SectionLabel>Projets</SectionLabel>
            {([['en-cours', 'En cours'], ['termines', 'Terminés']] as const).map(([k, label]) => (
              <button key={k} className={`filter-pill ${projetsFilter === k ? 'active' : ''}`} onClick={() => setProjetsFilter(k)}>
                {label} ({branches.filter(b => (b.status === 'completed') === (k === 'termines')).length})
              </button>
            ))}
          </div>
          <div className="branch-grid">
            {branches
              .filter(b => (b.status === 'completed') === (projetsFilter === 'termines'))
              .map((b, idx) => (
              <BranchCard key={b.id} branch={b} colorIndex={idx} taux={taux} onChanged={load} onDetail={() => setDetailBranch(b)} noBudget={!!project.no_budget} />
            ))}
          </div>
        </section>
      )}

      <CreateBranchSection noBudget={!!project.no_budget} projectId={project.id} members={members} onCreated={load} />

      <AssignMemberSection branches={branches} members={members} onAssigned={load} />

      <section className="stack10">
        <SectionLabel>Calendrier d'activité</SectionLabel>
        <ActivityCalendar projectId={project.id} />
      </section>

      <ConfirmDialog
        open={confirm === 'complete'}
        title="Terminer ce client ?"
        message="Le client sera marqué comme terminé. Le delta entre le temps alloué et le temps réel sera calculé."
        confirmLabel="Terminer le client"
        onConfirm={() => runAction('complete')}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'reactivate'}
        title="Remettre en cours ?"
        message={'Le statut "Terminé" et la date de complétion seront effacés.'}
        confirmLabel="Remettre en cours"
        onConfirm={() => runAction('reactivate')}
        onCancel={() => setConfirm(null)}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        title="Supprimer ce client ?"
        message="Tous les projets et entrées de temps seront supprimées. Cette action est irréversible."
        confirmLabel="Supprimer"
        danger
        onConfirm={() => runAction('delete')}
        onCancel={() => setConfirm(null)}
      />

      <EditProjectModal open={showEdit} project={project} onClose={() => { setShowEdit(false); load() }} onSaved={onExit} />

      {detailBranch && (
        <BranchDetailModal
          branch={detailBranch}
          projectId={project.id}
          projectName={project.name}
          members={members}
          onClose={() => { setFocus(null); setDetailBranch(null); load() }}
          onDeleted={() => { setFocus(null); setDetailBranch(null); load() }}
        />
      )}
    </div>
  )
}

// ── Budget devis ──────────────────────────────────────────────────────────────

function ProjectBudgetSection({ branches, taux }: { branches: Branch[]; taux: number | null }) {
  const totalHt = branches.reduce((s, b) => s + (b.budget_ht ?? 0), 0)
  const hasBudget = branches.some(b => b.budget_ht != null)
  const allocatedH = branches.reduce((s, b) => s + b.allocated_hours, 0)
  const tauxCible = taux ?? (allocatedH > 0 && totalHt > 0 ? totalHt / allocatedH : 0)

  return (
    <Card>
      <div className="stack10">
        <SectionLabel>Budget devis</SectionLabel>
        {hasBudget ? (
          <div className="row gap20">
            <div className="stack2"><span className="mini-label">HT</span><span className="budget-number">{formatEur(totalHt)}</span></div>
            <div className="stack2"><span className="mini-label">TTC (20%)</span><span className="budget-number muted">{formatEur(totalHt * 1.2)}</span></div>
            {tauxCible > 0 && (
              <div className="stack2"><span className="mini-label">Taux cible</span><span className="budget-number">{formatEur(tauxCible)}/h · {formatEur(tauxCible * HOURS_PER_DAY)}/j</span></div>
            )}
          </div>
        ) : (
          <p className="muted">Ajoutez un budget sur chaque projet pour voir le total ici.</p>
        )}
      </div>
    </Card>
  )
}

// ── Membres ───────────────────────────────────────────────────────────────────

function MembersSection({ projectId, members, allUsers, onChanged }: { projectId: string; members: Member[]; allUsers: Member[]; onChanged: () => Promise<void> }) {
  const [selected, setSelected] = useState('')
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const memberIds = new Set(members.map(m => m.id))
  const available = allUsers.filter(u => !memberIds.has(u.id))

  async function add() {
    setAdding(true)
    setError(null)
    try {
      await api.addProjectMember(projectId, selected)
      setSelected('')
      await onChanged()
    } catch {
      setError("Impossible d'ajouter ce membre")
    } finally {
      setAdding(false)
    }
  }

  return (
    <section className="stack10">
      <SectionLabel>Membres</SectionLabel>
      <Card>
        <div className="stack10">
          <div className="chips">
            {members.map((m, idx) => (
              <span key={m.id} className="chip">
                <Avatar id={m.id} name={displayName(m)} size={22} colorIndex={idx} hex={m.color} />
                {displayName(m)}
              </span>
            ))}
          </div>
          {available.length > 0 && (
            <>
              <div className="divider" />
              <div className="row gap8">
                <select className="input" value={selected} onChange={e => setSelected(e.target.value)}>
                  <option value="">Ajouter un membre…</option>
                  {available.map(u => <option key={u.id} value={u.id}>{displayName(u)}</option>)}
                </select>
                <button className="btn btn-accent" disabled={adding || !selected} onClick={add}>{adding ? '…' : 'Ajouter'}</button>
              </div>
              {error && <p className="error">{error}</p>}
            </>
          )}
        </div>
      </Card>
    </section>
  )
}

// ── Carte de projet ────────────────────────────────────────────────────────────

function BranchCard({ branch, colorIndex, taux, onChanged, onDetail, noBudget = false }: {
  noBudget?: boolean
  branch: Branch
  colorIndex: number
  taux: number | null
  onChanged: () => Promise<void>
  onDetail: () => void
}) {
  const timer = useTimer()
  const [showManual, setShowManual] = useState(false)
  const [hours, setHours] = useState('0')
  const [minutes, setMinutes] = useState('0')
  const [date, setDate] = useState(toDateInput(new Date()))
  const [savingManual, setSavingManual] = useState(false)
  const [manualError, setManualError] = useState<string | null>(null)
  const [toggling, setToggling] = useState(false)

  const monthly = branch.allocation_period === 'monthly'
  const used = monthly ? branch.month_logged_seconds : branch.logged_seconds
  const pct = consumedPct(used, branch.allocated_hours)
  const allocated = branch.allocated_hours * 3600
  const firstAssignee = branch.branch_assignments[0]
  const isActive = timer.active?.branch_id === branch.id
  const isPausedHere = !timer.active && timer.paused?.branchId === branch.id
  const isStarting = timer.busyBranchId === branch.id
  const anyBusy = timer.busyBranchId != null

  async function saveManual() {
    const total = (parseNum(hours) ?? 0) * 3600 + (parseNum(minutes) ?? 0) * 60
    if (total <= 0) { setShowManual(false); return }
    setSavingManual(true)
    setManualError(null)
    try {
      await api.createManualDuration(branch.id, combineDateTime(date, '00:00'), total)
      setShowManual(false)
      setHours('0')
      setMinutes('0')
      await onChanged()
      timer.bump()
    } catch (e) {
      setManualError(manualEntryError(e instanceof Error ? e.message : String(e)))
    } finally {
      setSavingManual(false)
    }
  }

  async function toggleStatus() {
    setToggling(true)
    try {
      if (branch.status === 'completed') await api.reactivateBranch(branch.id)
      else await api.completeBranch(branch.id)
      await onChanged()
    } catch (e) {
      alert(`Impossible de changer le statut du projet : ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setToggling(false)
    }
  }

  return (
    <div className="branch-card-wrap">
      <Card>
        <div className="stack12">
          <div className="row gap12">
            <div className="row gap11 grow min0">
              <Avatar name={firstAssignee ? assigneeName(firstAssignee) : branch.name} size={34} colorIndex={colorIndex} hex={firstAssignee?.profiles?.color ?? branch.color} />
              <div className="stack2 min0">
                <span className="row gap6 align-center"><span className="branch-name">{branch.name}</span>{(() => { const d = dueInfo(branch.due_date, branch.status === 'completed'); return d ? <span className={`due-chip${d.late ? ' late' : ''}`}>⚑ {d.label}</span> : null })()}</span>
                <span className="muted small">{firstAssignee ? assigneeName(firstAssignee) : 'Non assigné'}</span>
              </div>
            </div>
            <div className="row gap16">
              <div className="stack2 align-end">
                <div className="row baseline gap4">
                  <span className="mono strong">{formatDuration(used)}</span>
                  {allocated > 0 && !noBudget && <span className="muted small">/ {formatDuration(allocated)}{monthly ? ' / mois' : ''}</span>}
                </div>
                <span className="muted tiny-11">{noBudget ? 'Temps passé' : allocated > 0 ? `${pct}% · ${formatDuration(Math.max(0, allocated - used))} restant${monthly ? ' ce mois' : ''}` : 'Sans temps alloué'}</span>
              </div>
              <button className="btn btn-grey btn-small" onClick={onDetail}>Détails</button>
            </div>
          </div>

          {!noBudget && <BudgetBar pct={pct} height={6} />}
          <div className="row muted tiny-11" style={{ justifyContent: 'space-between' }}>
            <AiLive branchId={branch.id} baseSeconds={branch.ai_seconds} onStopped={onChanged} />
            <AiLink branchId={branch.id} aiSite={branch.ai_site ?? null} onChanged={onChanged} />
          </div>

          <BranchCommentsInline branchId={branch.id} />
          <BranchNotes branchId={branch.id} />

          {!noBudget && <BranchBudgetRow branch={branch} taux={taux} onChanged={onChanged} />}

          <BranchHistory branchId={branch.id} onChanged={onChanged} />

          <BranchFilesAccordion branchId={branch.id} />

          <div className="divider" />

          <div className="row gap8 timer-row">
            {isActive ? (
              <>
                <span className="pulse-dot" />
                <span className="mono strong accent">{formatElapsed(timer.elapsed)}</span>
                <div className="spacer" />
                <button className="timer-btn timer-btn-accent" onClick={timer.pause}>❚❚ Pause</button>
                <button className="timer-btn timer-btn-red" onClick={timer.stop}>■ Arrêter</button>
              </>
            ) : isPausedHere ? (
              <>
                <span className="muted">❚❚</span>
                <span className="mono muted">En pause · {formatElapsed(timer.elapsed)}</span>
                <div className="spacer" />
                <button className="timer-btn timer-btn-accent" disabled={anyBusy} onClick={timer.resume}>▶ Reprendre</button>
                <button className="timer-btn timer-btn-red" onClick={timer.stop}>■ Arrêter</button>
              </>
            ) : (
              <>
                <span className="muted small">Timer</span>
                <div className="spacer" />
                <button className="btn-launch" disabled={anyBusy} onClick={() => timer.start(branch.id)}>
                  {isStarting ? '…' : '▶'} Lancer
                </button>
              </>
            )}
          </div>
          {noBudget && isActive && timer.active && <EntryNote key={timer.active.id} entryId={timer.active.id} initial={timer.active.note ?? ''} />}
          {timer.error && (isActive || isPausedHere || isStarting) && <p className="error">{timer.error}</p>}

          <div className="divider" />

          {showManual ? (
            <div className="stack8">
              <div className="row gap8 align-end">
                <label className="field"><span className="field-label-sm">Heures</span><input className="input input-narrow" value={hours} onChange={e => setHours(e.target.value)} /></label>
                <label className="field"><span className="field-label-sm">Minutes</span><input className="input input-narrow" value={minutes} onChange={e => setMinutes(e.target.value)} /></label>
                <label className="field"><span className="field-label-sm">Date</span><input className="input" type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
              </div>
              {manualError && <p className="error">{manualError}</p>}
              <div className="row gap6">
                <button className="btn btn-accent btn-small" disabled={savingManual} onClick={saveManual}>{savingManual ? '…' : 'Ajouter'}</button>
                <button className="btn btn-bordered btn-small" onClick={() => { setShowManual(false); setManualError(null) }}>Annuler</button>
              </div>
            </div>
          ) : (
            <div className="row gap6">
              <button className="btn btn-bordered btn-small" onClick={() => setShowManual(true)}>+ Temps manuel</button>
              <div className="spacer" />
              {branch.status !== 'completed' && (
                <button className="btn btn-bordered btn-small text-green" disabled={toggling} onClick={toggleStatus}>{toggling ? '…' : '✓ Terminer'}</button>
              )}
            </div>
          )}
        </div>
      </Card>
      {branch.status === 'completed' && (
        <div className="branch-done-overlay">
          <span>✓ Terminée</span>
          <button className="btn btn-bordered btn-small" disabled={toggling} onClick={toggleStatus}>{toggling ? '…' : 'Reprendre'}</button>
        </div>
      )}
    </div>
  )
}

function BranchBudgetRow({ branch, taux, onChanged }: { branch: Branch; taux: number | null; onChanged: () => Promise<void> }) {
  const [editing, setEditing] = useState(false)
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [saving, setSaving] = useState(false)

  const ht = branch.budget_ht ?? 0
  const loggedH = branch.logged_seconds / 3600
  const allocatedH = branch.allocated_hours
  const tauxCible = taux ?? (allocatedH > 0 && ht > 0 ? ht / allocatedH : 0)
  const tauxEffectif = ht > 0 && loggedH > 0 ? ht / loggedH : null
  const better = tauxEffectif != null && tauxCible > 0 && tauxEffectif > tauxCible
  const hasRenta = tauxCible > 0 && loggedH > 0 && ht > 0
  const coutReel = tauxCible * loggedH
  const marge = ht - coutReel
  const isOver = hasRenta && coutReel > ht
  const barPct = hasRenta ? Math.min(coutReel / ht, 1) * 100 : 0
  const rentaPct = hasRenta ? Math.round((marge / ht) * 100) : 0

  async function save() {
    setSaving(true)
    try {
      await api.updateBranchBudget(branch.id, parseNum(input))
      await onChanged()
      setEditing(false)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="stack6">
      <div className="divider" />
      <div className="row">
        <button className="link-muted strong tiny-11" onClick={() => setOpen(o => !o)} aria-expanded={open}>
          {open || editing ? '▾' : '▸'} Budget devis{!open && !editing && branch.budget_ht != null ? ` · ${formatEur(branch.budget_ht)} HT` : ''}
        </button>
        <div className="spacer" />
        {!editing && (
          <button className="link-muted" onClick={() => { setOpen(true); setInput(branch.budget_ht != null ? String(branch.budget_ht) : ''); setEditing(true) }}>
            {branch.budget_ht != null ? 'Modifier' : '+ Ajouter'}
          </button>
        )}
      </div>
      {!open && !editing ? null : editing ? (
        <div className="row gap6">
          <input className="input" placeholder="Budget HT (€)" value={input} onChange={e => setInput(e.target.value)} autoFocus />
          <button className="link-accent" disabled={saving} onClick={save}>OK</button>
          <button className="link-muted" onClick={() => setEditing(false)}>✕</button>
        </div>
      ) : branch.budget_ht != null ? (
        <>
          <div className="row gap12">
            <div className="stack1"><span className="muted tiny">HT</span><span className="strong">{formatEur(branch.budget_ht)}</span></div>
            <div className="stack1"><span className="muted tiny">TTC</span><span className="muted">{formatEur(branch.budget_ht * 1.2)}</span></div>
            {tauxEffectif != null && (
              <div className="stack1"><span className="muted tiny">Taux effectif</span><span className={`strong small ${better ? 'text-green' : 'text-red'}`}>{formatEur(tauxEffectif)}/h · {formatEur(tauxEffectif * HOURS_PER_DAY)}/j</span></div>
            )}
          </div>
          {hasRenta && (
            <div className="stack3">
              <div className="row">
                <span className="muted tiny">Rentabilité</span>
                <div className="spacer" />
                <span className={`strong tiny-11 ${isOver ? 'text-red' : 'text-green'}`}>
                  {isOver ? '−' : '+'}{formatEur(Math.abs(marge))} ({isOver ? '−' : '+'}{Math.abs(rentaPct)}%)
                </span>
              </div>
              <div className="renta-track"><div className={`renta-fill ${isOver ? 'over' : ''}`} style={{ width: `${barPct}%` }} /></div>
            </div>
          )}
        </>
      ) : (
        <span className="muted tiny-11">Aucun budget défini</span>
      )}
    </div>
  )
}

// ── Commentaires (visibles sur la carte) ─────────────────────────────────────

function BranchCommentsInline({ branchId }: { branchId: string }) {
  const [open, setOpen] = useState(false)
  const [count, setCount] = useState<number | null>(null)
  useEffect(() => {
    api.getComments(branchId).then(cs => setCount(cs.filter(c => !c.parent_id && !c.resolved_at).length)).catch(() => undefined)
  }, [branchId, open])
  return (
    <div className="stack6">
      <div className="divider" />
      <button className="link-muted strong tiny-11" style={{ alignSelf: 'flex-start' }} onClick={() => setOpen(o => !o)} aria-expanded={open}>
        {open ? '▾' : '▸'} Commentaires{count ? ` · ${count} à traiter` : ''}
      </button>
      {open && <CommentThread branchId={branchId} compact />}
    </div>
  )
}

// ── Créer un projet ───────────────────────────────────────────────────────────

function CreateBranchSection({ projectId, members, onCreated, noBudget = false }: { noBudget?: boolean; projectId: string; members: Member[]; onCreated: () => Promise<void> }) {
  const [expanded, setExpanded] = useState(false)
  const [name, setName] = useState('')
  const [hours, setHours] = useState('')
  const [days, setDays] = useState('')
  const [period, setPeriod] = useState<'total' | 'monthly'>('total')
  const [budget, setBudget] = useState('')
  const [assignee, setAssignee] = useState('')
  const [color, setColor] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  async function create() {
    const h = daysHoursToHours(days, hours)
    if (!name.trim()) { setError('Nom requis'); return }
    setSaving(true)
    setError(null)
    setSuccess(false)
    try {
      const id = await api.createBranch(projectId, name.trim(), h, color, parseNum(budget), period)
      if (assignee) await api.assignUserToBranch(id, assignee)
      setName(''); setHours(''); setDays(''); setBudget(''); setAssignee(''); setColor(null)
      setSuccess(true)
      await onCreated()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="stack12">
      <button className="link-section" onClick={() => setExpanded(x => !x)}>
        <span>{expanded ? '⊖' : '⊕'}</span> Nouveau projet
      </button>
      {expanded && (
        <Card>
          <div className="stack12">
            <div className="row gap12 align-end">
              <Field label="Nom" style={{ flex: 1 }}>
                <input className="input" placeholder="Nom du projet" value={name} onChange={e => setName(e.target.value)} />
              </Field>
              {!noBudget && <>

              <Field label="Temps alloué (facultatif)" style={{ width: 300 }}>
                <div className="row gap6 align-center"><input className="input input-narrow" placeholder="0" value={days} onChange={e => setDays(e.target.value)} /><span className="muted small">j</span><input className="input input-narrow" placeholder="0" value={hours} onChange={e => setHours(e.target.value)} /><span className="muted small">h</span>
                  <select className="input" style={{ width: 'auto' }} value={period} onChange={e => setPeriod(e.target.value as 'total' | 'monthly')}><option value="total">au total</option><option value="monthly">par mois</option></select></div>
              </Field>
              <Field label="Budget HT (€)" style={{ width: 120 }}>
                <input className="input" placeholder="ex. 1500" value={budget} onChange={e => setBudget(e.target.value)} />
              </Field></>}
            </div>
            <Field label="Assigner à">
              <select className="input" value={assignee} onChange={e => setAssignee(e.target.value)}>
                <option value="">Sélectionner un membre…</option>
                {members.map(m => <option key={m.id} value={m.id}>{displayName(m)}</option>)}
              </select>
            </Field>
            <ColorPalette value={color} onChange={setColor} label="Couleur (optionnel)" />
            {error && <p className="error">{error}</p>}
            {success && <p className="accent small">✓ Projet créé !</p>}
            <div>
              <button className="btn btn-accent" disabled={saving || !name.trim() || !assignee} onClick={create}>
                {saving ? '…' : 'Créer le projet'}
              </button>
            </div>
          </div>
        </Card>
      )}
    </section>
  )
}

// ── Assigner un membre ────────────────────────────────────────────────────────

function AssignMemberSection({ branches, members, onAssigned }: { branches: Branch[]; members: Member[]; onAssigned: () => Promise<void> }) {
  const [branchId, setBranchId] = useState('')
  const [memberId, setMemberId] = useState('')
  const [assigning, setAssigning] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function assign() {
    setAssigning(true)
    setSuccess(false)
    setError(null)
    try {
      await api.assignUserToBranch(branchId, memberId)
      setSuccess(true)
      setBranchId('')
      setMemberId('')
      await onAssigned()
    } catch {
      setError("Impossible d'assigner ce membre")
    } finally {
      setAssigning(false)
    }
  }

  return (
    <section className="stack12">
      <SectionLabel>Assigner un membre à un projet</SectionLabel>
      <Card>
        <div className="stack12">
          <div className="row gap12 align-end wrap">
            <Field label="Projet">
              <select className="input" value={branchId} onChange={e => setBranchId(e.target.value)}>
                <option value="">Choisir un projet</option>
                {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
            <Field label="Membre">
              <select className="input" value={memberId} onChange={e => setMemberId(e.target.value)}>
                <option value="">Choisir un membre</option>
                {members.map(m => <option key={m.id} value={m.id}>{displayName(m)}</option>)}
              </select>
            </Field>
            <button className="btn btn-accent" disabled={assigning || !branchId || !memberId} onClick={assign}>{assigning ? '…' : 'Assigner'}</button>
          </div>
          {error && <p className="error">{error}</p>}
          {success && <p className="accent small">✓ Membre assigné !</p>}
        </div>
      </Card>
    </section>
  )
}

// ── Modifier le client ────────────────────────────────────────────────────────

function EditProjectModal({ open, project, onClose, onSaved }: { open: boolean; project: Project; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(project.name)
  const [color, setColor] = useState<string | null>(project.color)
  const [members, setMembers] = useState<Member[]>([])
  const [allUsers, setAllUsers] = useState<Member[]>([])
  const [selected, setSelected] = useState('')
  const [adding, setAdding] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [memberError, setMemberError] = useState<string | null>(null)

  const loadMembers = useCallback(async () => {
    const [m, u] = await Promise.all([api.getProjectMembers(project.id).catch(() => []), api.getAllUsers().catch(() => [])])
    setMembers(m)
    setAllUsers(u)
  }, [project.id])

  useEffect(() => {
    if (!open) return
    setName(project.name)
    setColor(project.color)
    loadMembers()
  }, [open, project, loadMembers])

  const ids = new Set(members.map(m => m.id))
  const available = allUsers.filter(u => !ids.has(u.id))

  async function save() {
    setSaving(true)
    setError(null)
    try {
      await api.updateProject(project.id, name.trim(), color)
      onClose()
      onSaved()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  async function add() {
    setAdding(true)
    setMemberError(null)
    try {
      await api.addProjectMember(project.id, selected)
      setSelected('')
      await loadMembers()
    } catch {
      setMemberError("Impossible d'ajouter ce membre")
    } finally {
      setAdding(false)
    }
  }

  async function remove(userId: string) {
    setMemberError(null)
    try {
      await api.removeProjectMember(project.id, userId)
      await loadMembers()
    } catch {
      setMemberError('Impossible de retirer ce membre')
    }
  }

  return (
    <Modal open={open} onClose={onClose} width={420}>
      <div className="modal-body stack20">
        <h2>Modifier le client</h2>
        <Field label="Nom">
          <input className="input" placeholder="Nom du client" value={name} onChange={e => setName(e.target.value)} />
        </Field>
        <ColorPalette value={color} onChange={setColor} label="Couleur" />
        <div className="stack8">
          <span className="field-label">Membres</span>
          <div>
            {members.map(m => (
              <div key={m.id} className="member-line">
                <span>{displayName(m)}</span>
                <div className="spacer" />
                <button className="link-red" onClick={() => remove(m.id)}>Retirer</button>
              </div>
            ))}
          </div>
          {available.length > 0 && (
            <div className="row gap8">
              <select className="input" value={selected} onChange={e => setSelected(e.target.value)}>
                <option value="">Ajouter un membre…</option>
                {available.map(u => <option key={u.id} value={u.id}>{displayName(u)}</option>)}
              </select>
              <button className="btn btn-accent" disabled={adding || !selected} onClick={add}>{adding ? '…' : 'Ajouter'}</button>
            </div>
          )}
          {memberError && <p className="error">{memberError}</p>}
        </div>
        {error && <p className="error">{error}</p>}
        <div className="row gap8">
          <button className="btn btn-accent" disabled={saving || !name.trim()} onClick={save}>{saving ? '…' : 'Enregistrer'}</button>
          <button className="btn btn-plain" onClick={onClose}>Annuler</button>
        </div>
      </div>
    </Modal>
  )
}

// ── Client & lien de suivi ────────────────────────────────────────────────────

function ProjectClientBar({ project }: { project: Project }) {
  const [open, setOpen] = useState(false)
  const [tjm, setTjm] = useState(project.tjm != null ? String(project.tjm) : '')
  const [contact, setContact] = useState(project.contact_name ?? '')
  const [email, setEmail] = useState(project.contact_email ?? '')
  const [phone, setPhone] = useState(project.contact_phone ?? '')
  const [notes, setNotes] = useState(project.client_notes ?? '')
  const [saved, setSaved] = useState({ tjm: project.tjm ?? null, contact: project.contact_name ?? '', email: project.contact_email ?? '', phone: project.contact_phone ?? '' })
  const [saving, setSaving] = useState(false)
  const [token, setToken] = useState<string | null>(project.share_token ?? null)
  const [copied, setCopied] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  async function save() {
    setSaving(true)
    setErr(null)
    try {
      const t = parseNum(tjm)
      await api.setProjectClientInfo(project.id, { tjm: t, contact_name: contact, contact_email: email, contact_phone: phone, client_notes: notes })
      setSaved({ tjm: t, contact, email, phone })
      setOpen(false)
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  async function toggleShare() {
    setErr(null)
    try { setToken(await api.setProjectShare(project.id, !token)) } catch (e) { setErr(e instanceof Error ? e.message : String(e)) }
  }

  const link = token ? `${WEB_URL}/suivi/${token}` : ''
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { /* */ }
  }

  const summary = [saved.contact, saved.email, saved.phone].filter(Boolean).join(' · ')
  return (
    <Card>
      <div className="stack12">
        <div className="row gap12 wrap align-center">
          <span className="mini-label">Client</span>
          {saved.tjm != null ? <span className="pill-muted">TJM {saved.tjm.toLocaleString('fr-FR')} €/j</span> : <span className="muted small">TJM non renseigné</span>}
          {summary && <span className="muted small ellipsis" style={{ maxWidth: 280 }}>{summary}</span>}
          <button className="btn btn-plain btn-small" onClick={() => setOpen(o => !o)}>{open ? 'Fermer' : '✎ Fiche client'}</button>
          <div className="spacer" />
          {token ? (
            <div className="row gap6 align-center">
              <input className="input share-input" readOnly value={link} onFocus={e => e.currentTarget.select()} />
              <button className="btn btn-soft btn-small" onClick={copy}>{copied ? '✓ Copié' : 'Copier'}</button>
              <button className="btn btn-bordered btn-small tint-red" onClick={toggleShare}>Couper</button>
            </div>
          ) : (
            <button className="btn btn-bordered btn-small" onClick={toggleShare}>🔗 Créer un lien de suivi client</button>
          )}
        </div>
        {open && (
          <div className="stack10">
            <div className="row gap12 wrap">
              <label className="field"><span className="field-label-sm">TJM négocié (€ HT / jour)</span><input className="input" style={{ width: 140 }} placeholder="ex. 450" value={tjm} onChange={e => setTjm(e.target.value)} /></label>
              <label className="field grow"><span className="field-label-sm">Contact</span><input className="input" value={contact} onChange={e => setContact(e.target.value)} /></label>
              <label className="field grow"><span className="field-label-sm">E-mail</span><input className="input" value={email} onChange={e => setEmail(e.target.value)} /></label>
              <label className="field grow"><span className="field-label-sm">Téléphone</span><input className="input" value={phone} onChange={e => setPhone(e.target.value)} /></label>
            </div>
            <label className="field"><span className="field-label-sm">Notes</span><textarea className="input" rows={2} value={notes} onChange={e => setNotes(e.target.value)} /></label>
            <div><button className="btn btn-accent" disabled={saving} onClick={save}>{saving ? '…' : 'Enregistrer'}</button></div>
          </div>
        )}
        {err && <p className="error">{err}</p>}
      </div>
    </Card>
  )
}

// ── Fichiers (accordéon sur la carte) ────────────────────────────────────────

function BranchFilesAccordion({ branchId }: { branchId: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="stack6">
      <div className="divider" />
      <button className="link-muted strong tiny-11" style={{ alignSelf: 'flex-start', textAlign: 'left' }} onClick={() => setOpen(o => !o)} aria-expanded={open}>
        {open ? '▾' : '▸'} Fichiers
      </button>
      {open && <BranchFiles branchId={branchId} />}
    </div>
  )
}
