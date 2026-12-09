import { useCallback, useEffect, useState } from 'react'
import * as api from '../lib/api'
import type { Member, Preferences, Project } from '../lib/types'
import { displayName, initials, parseNum, slugify } from '../lib/types'
import { ConfirmDialog, Modal, Spinner, readableOn } from '../components/ui'
import AccountEditor from '../components/AccountEditor'

const WEEKDAYS = [
  { value: 'monday', label: 'Lundi' },
  { value: 'tuesday', label: 'Mardi' },
  { value: 'wednesday', label: 'Mercredi' },
  { value: 'thursday', label: 'Jeudi' },
  { value: 'friday', label: 'Vendredi' },
  { value: 'saturday', label: 'Samedi' },
  { value: 'sunday', label: 'Dimanche' },
]

type Tab = 'prefs' | 'team' | 'projects'

export default function SettingsPage({ onProjectsChanged, onProfileSaved }: { onProjectsChanged: () => Promise<void>; onProfileSaved?: () => void }) {
  const [tab, setTab] = useState<Tab>('prefs')

  return (
    <div className="page">
      <div className="stack4">
        <h1 className="title-large">Paramètres</h1>
        <p className="muted">Configuration de votre espace SheTime.</p>
      </div>
      <div className="tabs">
        <button className={tab === 'prefs' ? 'on' : ''} onClick={() => setTab('prefs')}>⚙ Préférences</button>
        <button className={tab === 'team' ? 'on' : ''} onClick={() => setTab('team')}>👥 Équipe</button>
        <button className={tab === 'projects' ? 'on' : ''} onClick={() => setTab('projects')}>📁 Clients</button>
      </div>
      <div className="tab-panel">
        {tab === 'prefs' && <PreferencesTab />}
        {tab === 'team' && <TeamTab onProfileSaved={onProfileSaved} />}
        {tab === 'projects' && <ProjectsTab onProjectsChanged={onProjectsChanged} />}
      </div>
    </div>
  )
}

function PreferencesTab() {
  const [prefs, setPrefs] = useState<Preferences>(api.DEFAULT_PREFS)
  const [taux, setTaux] = useState('')
  const [saving, setSaving] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.getPreferences().then(p => {
      setPrefs(p)
      setTaux(p.taux_horaire != null ? String(p.taux_horaire) : '')
    })
  }, [])

  async function save() {
    setSaving(true)
    setError(null)
    try {
      await api.savePreferences({ ...prefs, taux_horaire: parseNum(taux) })
      setStatus('Préférences enregistrées')
      setTimeout(() => setStatus(null), 2000)
    } catch {
      setError("Impossible d'enregistrer")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="stack20">
      <fieldset className="group">
        <h3>Calendrier et horaires</h3>
        <div className="row gap16">
          <label className="field" style={{ maxWidth: 200 }}>
            <span className="field-label">Début de semaine</span>
            <select className="input" value={prefs.week_start} onChange={e => setPrefs(p => ({ ...p, week_start: e.target.value }))}>
              {WEEKDAYS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
          </label>
          <label className="field" style={{ maxWidth: 200 }}>
            <span className="field-label">Fin de semaine</span>
            <select className="input" value={prefs.week_end} onChange={e => setPrefs(p => ({ ...p, week_end: e.target.value }))}>
              {WEEKDAYS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
            </select>
          </label>
        </div>
        <span className="field-label">Matin</span>
        <div className="row gap16">
          <label className="field"><span className="field-label">Début</span><input className="input input-time" placeholder="08:30" value={prefs.day_start} onChange={e => setPrefs(p => ({ ...p, day_start: e.target.value }))} /></label>
          <label className="field"><span className="field-label">Fin</span><input className="input input-time" placeholder="12:30" value={prefs.pause_start ?? ''} onChange={e => setPrefs(p => ({ ...p, pause_start: e.target.value || null }))} /></label>
        </div>
        <span className="field-label">Après-midi</span>
        <div className="row gap16">
          <label className="field"><span className="field-label">Début</span><input className="input input-time" placeholder="14:00" value={prefs.pause_end ?? ''} onChange={e => setPrefs(p => ({ ...p, pause_end: e.target.value || null }))} /></label>
          <label className="field"><span className="field-label">Fin</span><input className="input input-time" placeholder="17:00" value={prefs.day_end} onChange={e => setPrefs(p => ({ ...p, day_end: e.target.value }))} /></label>
        </div>
        <span className="muted tiny-11">Un timer en cours s'arrête automatiquement à la fin du matin et à la fin de l'après-midi.</span>
        <span className="muted tiny-11">Format horaire HH:MM (ex: 08:30, 17:00)</span>
      </fieldset>

      <fieldset className="group">
        <h3>Facturation</h3>
        <label className="field">
          <span className="field-label">Taux horaire par défaut</span>
          <div className="row gap6">
            <input className="input input-time" placeholder="ex : 85" value={taux} onChange={e => setTaux(e.target.value)} />
            <span className="muted small">€/h HT</span>
          </div>
          <span className="muted tiny-11">Utilisé pour calculer la rentabilité des clients.</span>
        </label>
      </fieldset>

      {status && <p className="accent small">{status}</p>}
      {error && <p className="error">{error}</p>}
      <div><button className="btn btn-accent" disabled={saving} onClick={save}>{saving ? '…' : 'Enregistrer'}</button></div>
    </div>
  )
}

function TeamTab({ onProfileSaved }: { onProfileSaved?: () => void }) {
  const [users, setUsers] = useState<Member[]>([])
  const [me, setMe] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [confirm, setConfirm] = useState<Member | null>(null)
  const [editingSelf, setEditingSelf] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setUsers(await api.getAllUsers())
      setMe(await api.getUserId())
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function remove(u: Member) {
    setConfirm(null)
    setDeletingId(u.id)
    try {
      await api.deleteUser(u.id)
      setUsers(list => list.filter(x => x.id !== u.id))
    } catch (e) {
      setError(`Impossible de supprimer : ${e instanceof Error ? e.message : e}`)
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <div className="team">
      <div className="team-head">
        <strong className="small">Equipe</strong>
        <div className="spacer" />
        {loading ? <Spinner /> : <button className="icon-btn" title="Rafraîchir" onClick={load}>↻</button>}
      </div>
      {error ? (
        <p className="error pad16">{error}</p>
      ) : users.length === 0 && !loading ? (
        <p className="muted small pad16">Aucun membre</p>
      ) : (
        <div>
          {users.map(u => (
            <div key={u.id} className="team-row">
              <span className="team-avatar" style={u.color ? { background: u.color, color: readableOn(u.color) } : undefined}>{initials(displayName(u))}</span>
              <div className="stack1 grow">
                <span className="small medium-weight">
                  {displayName(u)} {u.id === me && <span className="muted">(vous)</span>}
                </span>
                {u.email && <span className="muted tiny-11">{u.email}</span>}
              </div>
              {u.id === me && (
                <button className="btn btn-bordered btn-small" onClick={() => setEditingSelf(true)}>✎ Modifier</button>
              )}
              {u.id !== me && (
                deletingId === u.id ? <Spinner /> : (
                  <button className="icon-btn" title="Supprimer ce compte" onClick={() => setConfirm(u)}>🗑</button>
                )
              )}
            </div>
          ))}
        </div>
      )}
      <Modal open={editingSelf} onClose={() => setEditingSelf(false)} width={560}>
        <div className="modal-header">
          <h3>Mon compte</h3>
          <button className="icon-btn" onClick={() => setEditingSelf(false)} title="Fermer">✕</button>
        </div>
        <div className="modal-body">
          <AccountEditor onSaved={() => { load(); onProfileSaved?.() }} />
        </div>
      </Modal>
      <ConfirmDialog
        open={confirm != null}
        title="Supprimer ce compte ?"
        message={confirm ? `Le compte de ${displayName(confirm)} sera définitivement supprimé.` : ''}
        confirmLabel={confirm ? `Supprimer ${displayName(confirm)}` : 'Supprimer'}
        danger
        onConfirm={() => confirm && remove(confirm)}
        onCancel={() => setConfirm(null)}
      />
    </div>
  )
}

function ProjectsTab({ onProjectsChanged }: { onProjectsChanged: () => Promise<void> }) {
  const [projects, setProjects] = useState<Project[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [name, setName] = useState('')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setProjects(await api.getAllProjects())
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  async function create() {
    setCreating(true)
    setCreateError(null)
    try {
      await api.createProject(name.trim(), slugify(name), null, null)
      setName('')
      setShowCreate(false)
      await Promise.all([load(), onProjectsChanged()])
    } catch (e) {
      setCreateError(e instanceof Error ? e.message : String(e))
    } finally {
      setCreating(false)
    }
  }

  async function setStatus(p: Project, status: 'archived' | 'active') {
    setError(null)
    try {
      await api.setProjectStatus(p.id, status)
      await Promise.all([load(), onProjectsChanged()])
    } catch {
      setError(status === 'archived' ? "Erreur lors de l'archivage" : 'Erreur lors de la réactivation')
    }
  }

  return (
    <div className="stack16">
      <div className="row">
        <h3>Tous les clients</h3>
        <div className="spacer" />
        <button className="btn btn-accent btn-small" onClick={() => setShowCreate(s => !s)}>+ Nouveau client</button>
      </div>

      {showCreate && (
        <fieldset className="group">
          <strong className="small">Créer un client</strong>
          <input className="input" placeholder="Nom du client" value={name} onChange={e => setName(e.target.value)} />
          {createError && <p className="error">{createError}</p>}
          <div className="row gap8">
            <button className="btn btn-accent" disabled={!name.trim() || !slugify(name) || creating} onClick={create}>{creating ? '…' : 'Créer'}</button>
            <button className="btn btn-bordered" onClick={() => setShowCreate(false)}>Annuler</button>
          </div>
        </fieldset>
      )}

      {loading ? <Spinner /> : (
        <div className="stack1">
          {projects.map(p => (
            <div key={p.id} className="project-line">
              <span className={`dot${p.status === 'active' ? '' : ' dot-muted'}`} />
              <span className="small grow">{p.name}</span>
              {p.status === 'active' ? (
                <button className="btn btn-bordered btn-small text-orange" onClick={() => setStatus(p, 'archived')}>Archiver</button>
              ) : (
                <>
                  <span className="pill-muted">Archivé</span>
                  <button className="btn btn-bordered btn-small accent" onClick={() => setStatus(p, 'active')}>Réactiver</button>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </div>
  )
}
