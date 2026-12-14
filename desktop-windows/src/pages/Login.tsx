import { useState } from 'react'
import { supabase } from '../lib/supabase'

export default function Login() {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [signUpSuccess, setSignUpSuccess] = useState(false)

  const disabled = loading || !email || !password || (mode === 'signup' && (!firstName || !lastName))

  function switchMode(m: 'login' | 'signup') {
    setMode(m)
    setError(null)
    setSignUpSuccess(false)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (disabled) return
    setLoading(true)
    setError(null)
    setSignUpSuccess(false)
    if (mode === 'login') {
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      if (error) setError('Email ou mot de passe incorrect')
    } else {
      const fullName = `${firstName} ${lastName}`.trim()
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { first_name: firstName, last_name: lastName, full_name: fullName } },
      })
      if (error) setError(error.message)
      else if (!data.session) setSignUpSuccess(true)
    }
    setLoading(false)
  }

  return (
    <div className="login-screen">
      <form className={`login-card${mode === 'signup' ? ' signup' : ''}`} onSubmit={submit}>
        <div className="login-logo">
          <span className="login-logo-circle">◷</span>
          <span className="login-logo-text">Sheb’app</span>
        </div>
        <div className="login-tabs">
          <button type="button" className={mode === 'login' ? 'on' : ''} onClick={() => switchMode('login')}>Connexion</button>
          <button type="button" className={mode === 'signup' ? 'on' : ''} onClick={() => switchMode('signup')}>Créer un compte</button>
        </div>
        <div className="login-fields">
          {mode === 'signup' && (
            <div className="row gap8">
              <input className="input" placeholder="Prénom" value={firstName} onChange={e => setFirstName(e.target.value)} />
              <input className="input" placeholder="Nom" value={lastName} onChange={e => setLastName(e.target.value)} />
            </div>
          )}
          <input className="input" type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} />
          <input className="input" type="password" placeholder="Mot de passe" value={password} onChange={e => setPassword(e.target.value)} />
          {error && <p className="error">{error}</p>}
          {signUpSuccess && <p className="accent small center">✓ Compte créé ! Vérifiez votre email pour confirmer.</p>}
          <button className="btn btn-accent btn-block" type="submit" disabled={disabled}>
            {loading ? '…' : mode === 'login' ? 'Se connecter' : 'Créer le compte'}
          </button>
        </div>
      </form>
    </div>
  )
}
