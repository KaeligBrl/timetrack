import { useCallback, useEffect, useState } from 'react'
import * as api from '../lib/api'
import type { Member, Preferences, Project } from '../lib/types'
import { displayName, parseNum, slugify } from '../lib/types'
import { Avatar, ConfirmDialog, Modal, Spinner } from '../components/ui'
import { FestiveChoices } from '../components/festive'
import { ReminderSettingsForm } from '../components/reminders'
import { notify } from '../components/Assistant'
import { supabase } from '../lib/supabase'
import AccountEditor from '../components/AccountEditor'
import MemberClients from '../components/MemberClients'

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
        <p className="muted">Configuration de votre espace Sheb’app.</p>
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

      <fieldset className="group">
        <h3>Rappels</h3>
        <span className="muted small">Une notification pour penser à faire une pause, ou à lancer ton chrono.</span>
        <ReminderSettingsForm test={notify} />
      </fieldset>

      <fieldset className="group">
        <h3>Déco de fête</h3>
        <span className="muted small">Choisis ta déco : elle ne s'affiche que pour toi. Sur le site et dans l'application, le changement est immédiat.</span>
        <FestiveChoices client={supabase} />
      </fieldset>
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
  const [adding, setAdding] = useState(false)
  const [nf, setNf] = useState({ first_name: '', last_name: '', email: '', password: '' })
  const [addMsg, setAddMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [addBusy, setAddBusy] = useState(false)
  async function addMember() {
    setAddBusy(true); setAddMsg(null)
    try {
      await api.createMember(nf)
      setAddMsg({ ok: true, text: `Compte créé pour ${nf.first_name}. Communique-lui son e-mail et son mot de passe.` })
      setNf({ first_name: '', last_name: '', email: '', password: '' }); setAdding(false); load()
    } catch (e) {
      setAddMsg({ ok: false, text: e instanceof Error ? e.message : String(e) })
    } finally { setAddBusy(false) }
  }
  const [editingSelf, setEditingSelf] = useState(false)
  const [status, setStatus] = useState<Map<string, api.TeamStatus>>(new Map())
  const [unlock, setUnlock] = useState<Member | null>(null)
  const iAmAdmin = !!(me && status.get(me)?.is_admin)
  async function act(fn: () => Promise<unknown>) {
    setUnlock(null)
    try { await fn(); await load() } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setUsers(await api.getAllUsers())
      setMe(await api.getUserId())
      setStatus(new Map((await api.getTeamStatus()).map(s => [s.user_id, s])))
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
        {iAmAdmin ? <button className="btn btn-accent btn-small" onClick={() => { setAdding(!adding); setAddMsg(null) }}>+ Ajouter un compte</button> : <span className="muted tiny-11">Ajout et suppression réservés aux admins</span>}
        {loading ? <Spinner /> : <button className="icon-btn" title="Rafraîchir" onClick={load}>↻</button>}
      </div>
      {adding && (
        <form className="stack8 pad16" onSubmit={e => { e.preventDefault(); addMember() }}>
          <div className="row gap10">
            <input className="input grow" placeholder="Prénom" value={nf.first_name} onChange={e => setNf({ ...nf, first_name: e.target.value })} required />
            <input className="input grow" placeholder="Nom" value={nf.last_name} onChange={e => setNf({ ...nf, last_name: e.target.value })} required />
          </div>
          <input className="input" type="email" placeholder="Adresse e-mail (sert à se connecter)" value={nf.email} onChange={e => setNf({ ...nf, email: e.target.value })} required autoComplete="off" />
          <input className="input" type="text" placeholder="Mot de passe (8 caractères min.)" minLength={8} value={nf.password} onChange={e => setNf({ ...nf, password: e.target.value })} required autoComplete="new-password" />
          <div className="row gap10">
            <button className="btn btn-accent" type="submit" disabled={addBusy}>{addBusy ? 'Création…' : 'Créer le compte'}</button>
            <button className="btn btn-plain" type="button" onClick={() => setAdding(false)}>Annuler</button>
          </div>
        </form>
      )}
      {addMsg && <p className={`pad16 ${addMsg.ok ? 'accent small' : 'error'}`}>{addMsg.text}</p>}
      {error ? (
        <p className="error pad16">{error}</p>
      ) : users.length === 0 && !loading ? (
        <p className="muted small pad16">Aucun membre</p>
      ) : (
        <div>
          {users.map(u => (
            <div key={u.id} className="team-row">
              <Avatar id={u.id} name={displayName(u)} size={28} hex={u.color} />
              <div className="stack1 grow">
                <span className="small medium-weight">
                  {displayName(u)} {u.id === me && <span className="muted">(vous)</span>}
                  {status.get(u.id)?.is_admin && <span className="accent tiny-11"> · Admin</span>}
                  {status.get(u.id)?.has_mfa && <span className="text-green tiny-11"> · ✓ Double authentification</span>}
                </span>
                {u.email && <span className="muted tiny-11">{u.email}</span>}
              </div>
              {u.id === me && (
                <button className="btn btn-bordered btn-small" onClick={() => setEditingSelf(true)}>✎ Modifier</button>
              )}
              {iAmAdmin && u.id !== me && <MemberClients userId={u.id} name={displayName(u)} />}
              {iAmAdmin && u.id !== me && <button className="link-muted" onClick={() => act(() => api.setAdmin(u.id, !status.get(u.id)?.is_admin))}>{status.get(u.id)?.is_admin ? 'Retirer admin' : 'Nommer admin'}</button>}
              {iAmAdmin && u.id !== me && status.get(u.id)?.has_mfa && <button className="link-muted" onClick={() => setUnlock(u)}>Téléphone perdu</button>}
              {iAmAdmin && u.id !== me && (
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
        open={unlock != null}
        title="Retirer sa double authentification ?"
        message={unlock ? `${displayName(unlock)} pourra se connecter avec son seul mot de passe, puis la réactiver sur son nouveau téléphone.` : ''}
        confirmLabel="Retirer"
        danger
        onConfirm={() => unlock && act(() => api.resetMfa(unlock.id))}
        onCancel={() => setUnlock(null)}
      />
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

  async function setNoBudget(id: string, value: boolean) {
    setError(null)
    try {
      await api.setClientNoBudget(id, value)
      await Promise.all([load(), onProjectsChanged()])
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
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

      {!loading && projects.length > 0 && (
        <fieldset className="group">
          <strong className="small">Clients sans budget</strong>
          <span className="muted small">Pour le travail offert (associations, bénévolat) ou pour nous-mêmes : pas de budget devis, de temps alloué ni de budget HT.</span>
          <select className="input" value="" onChange={e => e.target.value && setNoBudget(e.target.value, true)}>
            <option value="">{projects.some(p => !p.no_budget) ? 'Ajouter un client…' : 'Tous les clients sont déjà sans budget'}</option>
            {projects.filter(p => !p.no_budget).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          {projects.some(p => p.no_budget) && (
            <div className="row gap6 wrap align-center">
              <span className="small strong">Sans budget :</span>
              {projects.filter(p => p.no_budget).map(p => (
                <span key={p.id} className="pill-accent">{p.name} <button className="link-muted" aria-label={`Retirer ${p.name}`} onClick={() => setNoBudget(p.id, false)}>✕</button></span>
              ))}
            </div>
          )}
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
