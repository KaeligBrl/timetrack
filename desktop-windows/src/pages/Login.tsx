import { useEffect, useState, type CSSProperties } from 'react'
import { readableOn } from '../components/ui'
import { loginColor } from '../lib/api'
import { supabase } from '../lib/supabase'

/** Connexion seule : les comptes sont créés par l'équipe dans Paramètres. */
export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Couleur du compte, demandée au site dès que l'e-mail est complet
  const [color, setColor] = useState<string | null>(null)
  useEffect(() => {
    let live = true
    const t = setTimeout(() => { loginColor(email).then(c => { if (live) setColor(c) }) }, 250)
    return () => { live = false; clearTimeout(t) }
  }, [email])
  // Oublie la couleur du compte qui vient de se déconnecter
  useEffect(() => { for (const v of ['--accent', '--accent-rgb', '--accent-fg']) document.documentElement.style.removeProperty(v) }, [])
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
      <form className="login-card" onSubmit={submit} style={color ? { '--accent': color, '--accent-rgb': [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)).join(', '), '--accent-fg': readableOn(color) } as CSSProperties : undefined}>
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
