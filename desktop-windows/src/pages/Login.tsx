import { useState } from 'react'
import { supabase } from '../lib/supabase'

/** Connexion seule : les comptes sont créés par l'équipe dans Paramètres. */
export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const disabled = loading || !email || !password

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (disabled) return
    setLoading(true)
    setError(null)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setError('Email ou mot de passe incorrect')
    setLoading(false)
  }

  return (
    <div className="login-screen">
      <form className="login-card" onSubmit={submit}>
        <div className="login-logo">
          <img className="login-logo-icon" src="/icon.png" alt="" />
          <span className="login-logo-text">Sheb’app</span>
        </div>
        <div className="login-fields">
          <input className="input" type="email" name="username" autoComplete="username" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} />
          <input className="input" type="password" name="password" autoComplete="current-password" placeholder="Mot de passe" value={password} onChange={e => setPassword(e.target.value)} />
          {error && <p className="error">{error}</p>}
          <button className="btn btn-accent btn-block" type="submit" disabled={disabled}>{loading ? '…' : 'Se connecter'}</button>
        </div>
      </form>
    </div>
  )
}
