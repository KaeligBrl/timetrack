import { useEffect, useState } from 'react'
import * as api from '../lib/api'
import { Avatar } from '../components/ui'

export default function ProfilePage({ onSignOut, onProfileSaved }: { onSignOut: () => void; onProfileSaved: () => void }) {
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [color, setColor] = useState<string | null>(null)
  const [colorState, setColorState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.getProfile().then(p => {
      if (!p) return
      setFirstName(p.first_name ?? '')
      setLastName(p.last_name ?? '')
      setEmail(p.email ?? '')
      setColor(p.color ?? null)
    }).catch(() => undefined)
  }, [])

  async function saveColor(next: string | null) {
    setColor(next)
    setColorState('saving')
    try {
      await api.updateProfileColor(next)
      setColorState('saved')
      onProfileSaved()
    } catch {
      setColorState('error')
    }
  }

  async function save() {
    setSaving(true)
    setSuccess(false)
    setError(null)
    try {
      await api.updateProfile(firstName, lastName)
      setSuccess(true)
      onProfileSaved()
    } catch {
      setError('Impossible de sauvegarder')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page">
      <div className="stack4">
        <h1 className="title-large">Mon profil</h1>
        <p className="muted">Gérez les informations associées à votre compte SheTime.</p>
      </div>

      <fieldset className="group">
        <h3>Informations personnelles</h3>
        <span className="muted small">Votre prénom et nom seront affichés dans les branches et l'historique.</span>
        <div className="stack12 narrow">
          <label className="field"><span className="field-label">Prénom</span><input className="input" placeholder="Prénom" value={firstName} onChange={e => setFirstName(e.target.value)} /></label>
          <label className="field"><span className="field-label">Nom</span><input className="input" placeholder="Nom" value={lastName} onChange={e => setLastName(e.target.value)} /></label>
          <label className="field">
            <span className="field-label">Adresse e-mail</span>
            <input className="input" value={email} disabled />
            <span className="muted tiny-11">L'adresse e-mail est gérée par votre compte de connexion.</span>
          </label>
        </div>
        {error && <p className="error">{error}</p>}
        {success && <p className="accent small">Modifications enregistrées !</p>}
        <div><button className="btn btn-accent" disabled={saving} onClick={save}>{saving ? '…' : 'Enregistrer les modifications'}</button></div>
      </fieldset>

      <fieldset className="group">
        <h3>Ma couleur</h3>
        <span className="muted small">Elle identifie vos avatars partout dans SheTime, pour toute l'équipe. Choisissez celle que vous voulez.</span>
        <div className="row gap16 wrap">
          <Avatar name={[firstName, lastName].filter(Boolean).join(' ') || email || '?'} size={48} hex={color} />
          <label className="color-pick">
            <input
              type="color"
              value={color ?? '#0D9488'}
              onChange={e => { setColor(e.target.value.toUpperCase()); setColorState('idle') }}
            />
            <span>{color ?? 'Automatique'}</span>
          </label>
          <button className="btn btn-accent btn-small" disabled={colorState === 'saving'} onClick={() => saveColor(color)}>
            {colorState === 'saving' ? '…' : 'Enregistrer la couleur'}
          </button>
          {color && <button className="btn btn-plain btn-small" onClick={() => saveColor(null)}>Revenir à l'automatique</button>}
        </div>
        {colorState === 'saved' && <p className="accent small">Couleur enregistrée !</p>}
        {colorState === 'error' && <p className="error">Impossible d'enregistrer la couleur.</p>}
      </fieldset>

      <fieldset className="group">
        <h3>Compte</h3>
        <div><button className="btn btn-bordered tint-red" onClick={onSignOut}>⇥ Se déconnecter</button></div>
      </fieldset>
    </div>
  )
}
