import { useEffect, useState } from 'react'
import * as api from '../lib/api'
import type { Project } from '../lib/types'
import { combineDateTime, formatDuration, manualEntryError, toDateInput } from '../lib/types'
import { Field, Modal, Spinner } from './ui'

export default function ManualEntryModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [projects, setProjects] = useState<Project[]>([])
  const [branches, setBranches] = useState<{ id: string; name: string }[]>([])
  const [projectId, setProjectId] = useState('')
  const [branchId, setBranchId] = useState('')
  const [date, setDate] = useState(toDateInput(new Date()))
  const [start, setStart] = useState('09:00')
  const [end, setEnd] = useState('10:00')
  const [loadingBranches, setLoadingBranches] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    api.getProjects().then(setProjects).catch(() => setProjects([]))
  }, [open])

  useEffect(() => {
    setBranchId('')
    setBranches([])
    if (!projectId) return
    setLoadingBranches(true)
    api.getBranchesSimple(projectId)
      .then(setBranches)
      .catch(() => setBranches([]))
      .finally(() => setLoadingBranches(false))
  }, [projectId])

  const startDate = combineDateTime(date, start)
  const endDate = combineDateTime(date, end)
  const duration = Math.max(0, Math.floor((endDate.getTime() - startDate.getTime()) / 1000))

  async function save() {
    if (endDate <= startDate) {
      setError("L'heure de fin doit être après l'heure de début")
      return
    }
    setSaving(true)
    setError(null)
    try {
      await api.createManualEntry(branchId, startDate, endDate)
      onSaved()
      onClose()
    } catch (e) {
      setError(manualEntryError(e instanceof Error ? e.message : String(e)))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} width={420}>
      <div className="modal-header">
        <h3>Saisie manuelle</h3>
        <button className="icon-btn" onClick={onClose} aria-label="Fermer">✕</button>
      </div>
      <div className="modal-body">
        <Field label="Client">
          <select className="input" value={projectId} onChange={e => setProjectId(e.target.value)}>
            <option value="">Choisir un client</option>
            {projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="Projet">
          {loadingBranches ? <Spinner /> : (
            <select className="input" value={branchId} onChange={e => setBranchId(e.target.value)} disabled={!projectId || branches.length === 0}>
              <option value="">Choisir un projet</option>
              {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          )}
        </Field>
        <Field label="Date">
          <input className="input" type="date" value={date} onChange={e => setDate(e.target.value)} />
        </Field>
        <div className="row gap16">
          <Field label="Début"><input className="input" type="time" value={start} onChange={e => setStart(e.target.value)} /></Field>
          <Field label="Fin"><input className="input" type="time" value={end} onChange={e => setEnd(e.target.value)} /></Field>
        </div>
        {duration > 0 && <p className="muted"><span className="accent">⏱</span> Durée : {formatDuration(duration)}</p>}
        {error && <p className="error">{error}</p>}
      </div>
      <div className="modal-footer">
        <button className="btn btn-bordered" onClick={onClose}>Annuler</button>
        <div className="spacer" />
        <button className="btn btn-accent" disabled={saving || !branchId || duration <= 0} onClick={save}>
          {saving ? '…' : 'Enregistrer'}
        </button>
      </div>
    </Modal>
  )
}
