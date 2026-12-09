import { daysHoursToHours, formatAlloc, splitHours } from '../lib/days'
import { useCallback, useEffect, useState } from 'react'
import * as api from '../lib/api'
import { useTimer } from '../lib/timer'
import type { Branch, BranchComment, BranchEntry, Member } from '../lib/types'
import { combineDateTime, displayName, formatDuration, manualEntryError, parseNum, toDateInput } from '../lib/types'
import { Avatar, BudgetBar, ColorPalette, ConfirmDialog, Modal } from './ui'

interface Props {
  branch: Branch
  projectId: string
  projectName: string
  members: Member[]
  onClose: () => void
  onDeleted: () => void
}

export default function BranchDetailModal({ branch, projectName, members, onClose, onDeleted }: Props) {
  const { bump } = useTimer()
  const [entries, setEntries] = useState<BranchEntry[]>([])
  const [loadingEntries, setLoadingEntries] = useState(true)
  const [status, setStatus] = useState(branch.status)
  const [completedAt, setCompletedAt] = useState(branch.completed_at)
  const [assigned, setAssigned] = useState<string[]>(branch.branch_assignments.map(a => a.user_id))

  const [hours, setHours] = useState('0')
  const [minutes, setMinutes] = useState('0')
  const [date, setDate] = useState(toDateInput(new Date()))
  const [savingManual, setSavingManual] = useState(false)
  const [manualError, setManualError] = useState<string | null>(null)
  const [manualSuccess, setManualSuccess] = useState(false)

  const [editName, setEditName] = useState(branch.name)
  const [editPeriod, setEditPeriod] = useState<'total' | 'monthly'>(branch.allocation_period ?? 'total')
  const [editDays, setEditDays] = useState(String(splitHours(branch.allocated_hours).days))
  const [editHours, setEditHours] = useState(String(splitHours(branch.allocated_hours).hours))
  const [editColor, setEditColor] = useState<string | null>(branch.color)
  const [editDue, setEditDue] = useState(branch.due_date ?? '')
  const [me, setMe] = useState<string | null>(null)
  const [comments, setComments] = useState<BranchComment[]>([])
  const [newComment, setNewComment] = useState('')
  const [posting, setPosting] = useState(false)
  const [noteEditing, setNoteEditing] = useState<{ id: string; text: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveSuccess, setSaveSuccess] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [deletingEntryId, setDeletingEntryId] = useState<string | null>(null)
  const [toggling, setToggling] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const loadEntries = useCallback(async () => {
    setLoadingEntries(true)
    try {
      setEntries(await api.getEntriesForBranch(branch.id))
    } catch {
      setEntries([])
    } finally {
      setLoadingEntries(false)
    }
  }, [branch.id])

  useEffect(() => { loadEntries() }, [loadEntries])

  const loadComments = useCallback(async () => {
    try { setComments(await api.getComments(branch.id)) } catch { setComments([]) }
  }, [branch.id])
  useEffect(() => { loadComments(); api.getUserId().then(setMe) }, [loadComments])

  async function postComment() {
    const body = newComment.trim()
    if (!body) return
    setPosting(true)
    try {
      await api.addComment(branch.id, body)
      setNewComment('')
      await loadComments()
    } catch (e) {
      setError(`Commentaire non envoyé : ${e instanceof Error ? e.message : e}`)
    } finally {
      setPosting(false)
    }
  }

  async function removeComment(id: string) {
    try { await api.deleteComment(id); setComments(cs => cs.filter(c => c.id !== id)) } catch { /* */ }
  }

  async function saveNote() {
    if (!noteEditing) return
    const { id, text } = noteEditing
    try {
      await api.setEntryNote(id, text)
      setEntries(es => es.map(e => e.id === id ? { ...e, note: text.trim() || null } : e))
      setNoteEditing(null)
    } catch (e) {
      setError(`Note non enregistrée : ${e instanceof Error ? e.message : e}`)
    }
  }

  const monthly = branch.allocation_period === 'monthly'
  const logged = monthly ? branch.month_logged_seconds : (entries.reduce((s, e) => s + e.duration_seconds, 0) || branch.logged_seconds)
  const allocated = branch.allocated_hours * 3600
  const pct = allocated > 0 ? Math.min(100, Math.floor((logged / allocated) * 100)) : 0

  async function saveManual() {
    const total = (parseNum(hours) ?? 0) * 3600 + (parseNum(minutes) ?? 0) * 60
    if (total <= 0) { setManualError('Durée invalide (heures et minutes à 0).'); return }
    setSavingManual(true)
    setManualError(null)
    setManualSuccess(false)
    try {
      const start = combineDateTime(date, '09:00')
      await api.createManualEntry(branch.id, start, new Date(start.getTime() + total * 1000))
      setHours('0'); setMinutes('0'); setDate(toDateInput(new Date()))
      setManualSuccess(true)
      await loadEntries()
      bump()
    } catch (e) {
      setManualError(manualEntryError(e instanceof Error ? e.message : String(e)))
    } finally {
      setSavingManual(false)
    }
  }

  async function save() {
    const h = daysHoursToHours(editDays, editHours)
    if (!editName.trim()) { setError('Nom et heures valides requis.'); return }
    setSaving(true)
    setError(null)
    setSaveSuccess(false)
    try {
      await api.updateBranch(branch.id, editName.trim(), h, editColor, editPeriod)
      if ((editDue || null) !== (branch.due_date ?? null)) await api.setBranchDueDate(branch.id, editDue || null)
      setSaveSuccess(true)
    } catch (e) {
      setError(`Impossible de modifier : ${e instanceof Error ? e.message : e}`)
    } finally {
      setSaving(false)
    }
  }

  async function changeColor(c: string | null) {
    setEditColor(c)
    try {
      await api.updateBranchColor(branch.id, c)
    } catch (e) {
      setError(`Couleur non enregistrée : ${e instanceof Error ? e.message : e}`)
    }
  }

  async function toggleAssign(userId: string) {
    try {
      if (assigned.includes(userId)) {
        await api.unassignUserFromBranch(branch.id, userId)
        setAssigned(a => a.filter(id => id !== userId))
      } else {
        await api.assignUserToBranch(branch.id, userId)
        setAssigned(a => [...a, userId])
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  async function deleteEntry(id: string) {
    setDeletingEntryId(id)
    try {
      await api.deleteTimeEntry(id)
      setEntries(es => es.filter(e => e.id !== id))
      bump()
    } catch {
      setError("Impossible de supprimer l'entrée.")
    } finally {
      setDeletingEntryId(null)
    }
  }

  async function toggleComplete() {
    setToggling(true)
    try {
      if (status === 'completed') {
        await api.reactivateBranch(branch.id)
        setStatus('active')
        setCompletedAt(null)
      } else {
        await api.completeBranch(branch.id)
        setStatus('completed')
        setCompletedAt(new Date().toISOString())
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setToggling(false)
    }
  }

  async function remove() {
    setConfirmDelete(false)
    setDeleting(true)
    try {
      await api.deleteBranch(branch.id)
      onDeleted()
    } catch (e) {
      setError(`Impossible de supprimer : ${e instanceof Error ? e.message : e}`)
      setDeleting(false)
    }
  }

  const timeFmt = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

  return (
    <Modal open onClose={onClose} width={560}>
      <div className="modal-header">
        <div className="stack4">
          <h2>{branch.name}</h2>
          <span className="muted">{projectName}</span>
        </div>
        <button className="icon-btn" onClick={onClose} aria-label="Fermer">✕</button>
      </div>
      <div className="modal-body modal-scroll stack24">
        {status === 'completed' && (
          <div className="done-banner">
            <span className="text-green">✔</span>
            <div className="stack2 grow">
              <strong className="text-green">Projet terminé</strong>
              {completedAt && <span className="muted tiny-11">le {new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(new Date(completedAt))}</span>}
            </div>
            <button className="btn btn-bordered btn-small" disabled={toggling} onClick={toggleComplete}>{toggling ? '…' : 'Réactiver'}</button>
          </div>
        )}

        <fieldset className="group">
          <legend>Budget</legend>
          <div className="row">
            <Stat label="Alloué" value={branch.allocated_hours > 0 ? formatAlloc(branch.allocated_hours) + (branch.allocation_period === "monthly" ? " / mois" : "") : "Non défini"} />
            <div className="spacer" />
            <Stat label={monthly ? "Consommé ce mois" : "Consommé"} value={formatDuration(logged)} />
            <div className="spacer" />
            <Stat label="Restant" value={allocated > 0 ? formatDuration(Math.max(0, allocated - logged)) : "—"} />
          </div>
          <BudgetBar pct={pct} height={7} />
          <span className="muted tiny-11">{pct}% consommé</span>
        </fieldset>

        <fieldset className="group">
          <legend>Membres assignés</legend>
          {members.length === 0 ? (
            <span className="muted small">Aucun membre dans ce client.</span>
          ) : members.map(m => {
            const on = assigned.includes(m.id)
            return (
              <div key={m.id} className="member-line">
                <span className={on ? 'strong' : ''}>{displayName(m)}</span>
                <div className="spacer" />
                <button className={`btn btn-small ${on ? 'btn-bordered tint-red' : 'btn-soft'}`} onClick={() => toggleAssign(m.id)}>
                  {on ? 'Retirer' : 'Assigner'}
                </button>
              </div>
            )
          })}
        </fieldset>

        <fieldset className="group">
          <legend>Ajouter du temps manuellement</legend>
          <div className="row gap12 align-end">
            <label className="field"><span className="field-label-sm">Heures</span><input className="input input-narrow" value={hours} onChange={e => setHours(e.target.value)} /></label>
            <label className="field"><span className="field-label-sm">Minutes</span><input className="input input-narrow" value={minutes} onChange={e => setMinutes(e.target.value)} /></label>
            <label className="field"><span className="field-label-sm">Date</span><input className="input" type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
          </div>
          {manualError && <p className="error">{manualError}</p>}
          {manualSuccess && <p className="accent small">✓ Temps ajouté</p>}
          <div><button className="btn btn-accent" disabled={savingManual} onClick={saveManual}>{savingManual ? 'Enregistrement…' : 'Ajouter'}</button></div>
        </fieldset>

        <fieldset className="group">
          <legend>Modifier le projet</legend>
          <label className="field"><span className="field-label-sm">Nom</span><input className="input" value={editName} onChange={e => setEditName(e.target.value)} /></label>
          <label className="field"><span className="field-label-sm">Temps alloué</span><div className="row gap6 align-center"><input className="input input-narrow" placeholder="0" value={editDays} onChange={e => setEditDays(e.target.value)} /><span className="muted small">j</span><input className="input input-narrow" placeholder="0" value={editHours} onChange={e => setEditHours(e.target.value)} /><span className="muted small">h</span><select className="input" style={{ width: 'auto' }} value={editPeriod} onChange={e => setEditPeriod(e.target.value as 'total' | 'monthly')}><option value="total">au total</option><option value="monthly">par mois</option></select></div></label>
          <label className="field"><span className="field-label-sm">Échéance</span><div className="row gap6 align-center"><input className="input" type="date" value={editDue} onChange={e => setEditDue(e.target.value)} />{editDue && <button className="btn btn-plain btn-small" onClick={() => setEditDue('')}>Retirer</button>}</div></label>
          <ColorPalette value={editColor} onChange={changeColor} label="Couleur (optionnel)" />
          {error && <p className="error">{error}</p>}
          {saveSuccess && <p className="accent small">✓ Modifications enregistrées</p>}
          <div><button className="btn btn-accent" disabled={saving} onClick={save}>{saving ? 'Enregistrement…' : 'Enregistrer'}</button></div>
        </fieldset>

        <fieldset className="group">
          <legend>Activités ({entries.length})</legend>
          {loadingEntries ? (
            <span className="muted small">Chargement…</span>
          ) : entries.length === 0 ? (
            <span className="muted small">Aucune entrée de temps.</span>
          ) : (
            <div>
              {entries.map(e => (
                <div key={e.id} className="stack4">
                <div className="entry-line">
                  <div className="stack2">
                    <span className="muted tiny-11">{new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(e.started_at))}</span>
                    <span className="mono small">{timeFmt(e.started_at)} → {e.ended_at ? timeFmt(e.ended_at) : '—'}</span>
                  </div>
                  <div className="spacer" />
                  <span className="muted tiny-11 ellipsis">{e.user_name}</span>
                  <span className="mono small">{formatDuration(e.duration_seconds)}</span>
                  <button className="icon-btn text-red" disabled={deletingEntryId != null} onClick={() => deleteEntry(e.id)} title="Supprimer">
                    {deletingEntryId === e.id ? '…' : '🗑'}
                  </button>
                </div>
                {noteEditing?.id === e.id ? (
                  <div className="row gap6">
                    <input className="input grow" autoFocus placeholder="ex. retours client v2" value={noteEditing.text}
                      onChange={ev => setNoteEditing({ id: e.id, text: ev.target.value })}
                      onKeyDown={ev => { if (ev.key === 'Enter') saveNote(); if (ev.key === 'Escape') setNoteEditing(null) }} />
                    <button className="btn btn-accent btn-small" onClick={saveNote}>OK</button>
                  </div>
                ) : e.note ? (
                  <button className="entry-note" disabled={e.user_id !== me} onClick={() => setNoteEditing({ id: e.id, text: e.note ?? '' })}>📝 {e.note}</button>
                ) : e.user_id === me ? (
                  <button className="entry-note muted" onClick={() => setNoteEditing({ id: e.id, text: '' })}>+ note</button>
                ) : null}
                </div>
              ))}
            </div>
          )}
        </fieldset>

        <fieldset className="group">
          <legend>Commentaires ({comments.length})</legend>
          {comments.length === 0 && <span className="muted small">Aucun commentaire pour l'instant.</span>}
          {comments.map(c => (
            <div key={c.id} className="comment">
              <Avatar name={c.user_name} size={24} hex={c.user_color} />
              <div className="stack2 grow">
                <span className="tiny-11"><strong>{c.user_name}</strong> <span className="muted">· {new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(c.created_at))}</span></span>
                <span className="small comment-body">{c.body}</span>
              </div>
              {c.user_id === me && <button className="icon-btn muted" title="Supprimer" onClick={() => removeComment(c.id)}>✕</button>}
            </div>
          ))}
          <div className="row gap6">
            <textarea className="input grow" rows={2} placeholder="Écrire un commentaire…" value={newComment}
              onChange={e => setNewComment(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) postComment() }} />
            <button className="btn btn-accent" disabled={posting || !newComment.trim()} onClick={postComment}>{posting ? '…' : 'Envoyer'}</button>
          </div>
        </fieldset>

        {status !== 'completed' && (
          <fieldset className="group">
            <div className="row">
              <div className="stack2">
                <strong className="small">Marquer comme terminée</strong>
                <span className="muted tiny-11">Le projet sera archivé mais consultable.</span>
              </div>
              <div className="spacer" />
              <button className="btn btn-bordered tint-green" disabled={toggling} onClick={toggleComplete}>{toggling ? '…' : '✓ Terminer'}</button>
            </div>
          </fieldset>
        )}

        <fieldset className="group">
          <strong className="small text-red">Zone dangereuse</strong>
          <span className="muted small">La suppression est définitive et supprime aussi tout l'historique de temps lié à ce projet.</span>
          <div><button className="btn btn-bordered tint-red" disabled={deleting} onClick={() => setConfirmDelete(true)}>Supprimer le projet</button></div>
        </fieldset>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title={`Supprimer « ${branch.name} » ?`}
        message="Cette action est irréversible."
        confirmLabel="Supprimer"
        danger
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </Modal>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stack2">
      <span className="muted tiny">{label}</span>
      <span className="mono strong small">{value}</span>
    </div>
  )
}
