import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

interface Props {
  onSignOut: () => void
  userEmail: string | undefined
}

export default function ProfilePage({ onSignOut, userEmail }: Props) {
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return setLoading(false)
      const { data } = await supabase
        .from('profiles')
        .select('first_name, last_name')
        .eq('id', user.id)
        .single()
      if (data) {
        setFirstName(data.first_name ?? '')
        setLastName(data.last_name ?? '')
      }
      setLoading(false)
    })
  }, [])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setSuccess(false)
    setError(null)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return setSaving(false)
    const fullName = [firstName, lastName].filter(Boolean).join(' ')
    const { error: err } = await supabase
      .from('profiles')
      .update({ first_name: firstName, last_name: lastName, full_name: fullName })
      .eq('id', user.id)
    setSaving(false)
    if (err) {
      setError('Impossible de sauvegarder les modifications.')
    } else {
      setSuccess(true)
      setTimeout(() => setSuccess(false), 2500)
    }
  }

  const initials = [firstName[0], lastName[0]].filter(Boolean).join('').toUpperCase() || (userEmail?.[0] ?? '?').toUpperCase()

  return (
    <div className="page">
      <div>
        <h2>Mon profil</h2>
        <p className="muted">Gérez les informations associées à votre compte.</p>
      </div>

      {loading ? <p className="muted">Chargement…</p> : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20, maxWidth: 480 }}>

          {/* Avatar */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div style={{
              width: 64, height: 64, borderRadius: '50%',
              background: 'var(--accent)', display: 'flex', alignItems: 'center',
              justifyContent: 'center', fontSize: 24, fontWeight: 700, color: '#fff', flexShrink: 0
            }}>
              {initials}
            </div>
            <div>
              <p style={{ fontWeight: 600, fontSize: 15 }}>
                {[firstName, lastName].filter(Boolean).join(' ') || userEmail || 'Utilisateur'}
              </p>
              <p className="muted">{userEmail}</p>
            </div>
          </div>

          {/* Informations personnelles */}
          <div className="card">
            <div className="card-header"><h3 className="card-title">Informations personnelles</h3></div>
            <div className="card-body">
              <p className="muted-xs" style={{ marginBottom: 16 }}>
                Votre prénom et nom seront affichés dans les tâches et l'historique.
              </p>
              <form onSubmit={save} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  <label className="form-label" style={{ flex: 1, minWidth: 160 }}>Prénom
                    <input
                      className="field-input"
                      placeholder="Prénom"
                      value={firstName}
                      onChange={e => setFirstName(e.target.value)}
                    />
                  </label>
                  <label className="form-label" style={{ flex: 1, minWidth: 160 }}>Nom
                    <input
                      className="field-input"
                      placeholder="Nom"
                      value={lastName}
                      onChange={e => setLastName(e.target.value)}
                    />
                  </label>
                </div>
                <label className="form-label">Adresse e-mail
                  <input
                    className="field-input"
                    value={userEmail ?? ''}
                    disabled
                    style={{ opacity: 0.6, cursor: 'not-allowed' }}
                  />
                  <span className="muted-xs">L'adresse e-mail est gérée par votre compte de connexion.</span>
                </label>
                {error && <p style={{ color: 'var(--red)', fontSize: 13 }}>{error}</p>}
                {success && <p style={{ color: 'var(--accent)', fontSize: 13 }}>Modifications enregistrées ✓</p>}
                <div>
                  <button className="btn btn-primary" type="submit" disabled={saving}>
                    {saving ? 'Enregistrement…' : 'Enregistrer les modifications'}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Compte */}
          <div className="card">
            <div className="card-header"><h3 className="card-title">Compte</h3></div>
            <div className="card-body">
              <button className="btn btn-outline-red" onClick={onSignOut}>
                Déconnexion
              </button>
            </div>
          </div>

        </div>
      )}
    </div>
  )
}
