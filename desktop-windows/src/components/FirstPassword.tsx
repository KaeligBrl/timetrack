import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'

/** Compte créé par un admin : à la première connexion, choisir son propre mot de passe. */
export default function FirstPassword({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (password.length < 8) { setError('Le mot de passe doit contenir au moins 8 caractères.'); return }
    if (password !== confirmation) { setError('Les deux mots de passe ne correspondent pas.'); return }
    setSaving(true)
    const { error } = await supabase.auth.updateUser({ password, data: { must_change_password: false } })
    setSaving(false)
    if (error) {
      setError(/different|same/i.test(error.message) ? 'Choisis un mot de passe différent de celui reçu à l’inscription.' : error.message)
      return
    }
    onDone()
  }

  return (
    <div className="login-screen">
      <form className="login-card" onSubmit={submit}>
        <div className="login-logo">
          <img className="login-logo-icon" src="/icon.png" alt="" />
          <span className="login-logo-text">Bienvenue !</span>
        </div>
        <p className="muted small" style={{ textAlign: 'center' }}>Pour ta première connexion, choisis ton propre mot de passe à la place de celui reçu à l’inscription.</p>
        <div className="login-fields">
          <input className="input" type="password" autoComplete="new-password" placeholder="Nouveau mot de passe" value={password} onChange={e => setPassword(e.target.value)} />
          <input className="input" type="password" autoComplete="new-password" placeholder="Confirmer le mot de passe" value={confirmation} onChange={e => setConfirmation(e.target.value)} />
          {error && <p className="error">{error}</p>}
          <button className="btn btn-accent btn-block" type="submit" disabled={saving || !password || !confirmation}>{saving ? '…' : 'Enregistrer'}</button>
        </div>
      </form>
    </div>
  )
}
