import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { loginColor } from '../lib/api'
import { accentStyle } from './ui'
import { supabase } from '../lib/supabase'
import { activeFactor, cleanCode, disableMfa, needsCode, startEnroll, verifyCode } from '../lib/mfa'

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

function CodeForm({ label, run, onCancel }: { label: string; run: (code: string) => Promise<void>; onCancel?: () => void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    try { await run(code) } catch (err) { setError(message(err)); setCode(''); setBusy(false) }
  }
  return (
    <form onSubmit={submit} className="stack12">
      <input className="input" style={{ maxWidth: 170, textAlign: 'center', fontSize: 18, letterSpacing: 4 }} aria-label="Code à 6 chiffres" autoFocus inputMode="numeric" autoComplete="one-time-code" placeholder="123456" value={code} onChange={e => setCode(cleanCode(e.target.value))} />
      {error && <p role="alert" className="error">{error}</p>}
      <div className="row gap8">
        <button type="submit" className="btn btn-accent" disabled={busy || code.length !== 6}>{busy ? 'Vérification…' : label}</button>
        {onCancel && <button type="button" className="btn btn-bordered" onClick={onCancel}>Annuler</button>}
      </div>
    </form>
  )
}

/** N'affiche l'app qu'une fois le code saisi, si la double authentification est activée. */
export function MfaGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<'loading' | 'code' | 'ok'>('loading')
  useEffect(() => { needsCode(supabase).then(n => setState(n ? 'code' : 'ok')) }, [])
  if (state === 'loading') return <div className="splash">Chargement…</div>
  if (state === 'ok') return <>{children}</>
  return <CodeScreen onOk={() => setState('ok')} />
}

/** Six cases ; un seul vrai champ par-dessus, pour garder le collage et le remplissage automatique du code. */
function CodeBoxes({ value, disabled, invalid, onChange }: { value: string; disabled: boolean; invalid: boolean; onChange: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { if (!disabled) ref.current?.focus() }, [disabled]) // revient dans le champ après une erreur
  return (
    <div className={`code-boxes${invalid ? ' invalid' : ''}${disabled ? ' busy' : ''}`}>
      <input ref={ref} aria-label="Code à 6 chiffres" aria-invalid={invalid} inputMode="numeric" autoComplete="one-time-code" disabled={disabled} value={value} onChange={e => onChange(cleanCode(e.target.value))} />
      {Array.from({ length: 6 }, (_, i) => <span key={i} aria-hidden="true" className={`${value[i] ? 'filled' : ''}${i === Math.min(value.length, 5) ? ' next' : ''}`}>{value[i] ?? ''}</span>)}
    </div>
  )
}

/** Écran du code après la connexion : validé tout seul au 6e chiffre. */
function CodeScreen({ onOk }: { onOk: () => void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [color, setColor] = useState<string | null>(null)
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { const e = data.session?.user.email ?? ''; setEmail(e); return loginColor(e) }).then(setColor, () => undefined)
  }, [])
  async function check(c: string) {
    if (busy || c.length !== 6) return
    setBusy(true); setError(null)
    try { await verifyCode(supabase, c); onOk() } catch (e) { setError(message(e)); setCode(''); setBusy(false) }
  }
  return (
    <div className="login-screen">
      <form className="login-card code-card" style={accentStyle(color)} onSubmit={e => { e.preventDefault(); check(code) }}>
        <img className="login-logo-icon" src="/icon.png" alt="" />
        <h2>Vérification</h2>
        <p className="muted small">Ouvre ton application d’authentification et saisis le code à 6 chiffres de Sheb’app.</p>
        <CodeBoxes value={code} disabled={busy} invalid={!!error && !code} onChange={v => { setCode(v); if (v) setError(null); check(v) }} />
        {error && <p role="alert" className="error">{error}</p>}
        <button type="submit" className="btn btn-accent btn-block" disabled={busy || code.length !== 6}>{busy ? 'Vérification…' : 'Valider'}</button>
        <p className="code-help muted tiny-11">Téléphone perdu ? Demande à un admin de réinitialiser ta double authentification.</p>
        <div className="code-foot muted small">
          {email && <div style={{ overflowWrap: 'anywhere' }}>{email}</div>}
          <button type="button" className="link-accent" onClick={() => supabase.auth.signOut()}>Utiliser un autre compte</button>
        </div>
      </form>
    </div>
  )
}

/** Mon profil : activer ou désactiver. */
export function MfaSettings() {
  const [on, setOn] = useState<boolean | null>(null)
  const [setup, setSetup] = useState<{ id: string; qr: string; secret: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const [disabling, setDisabling] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { activeFactor(supabase).then(f => setOn(!!f), e => setError(message(e))) }, [])
  return (
    <fieldset className="group">
      <h3>Double authentification</h3>
      {error && <p role="alert" className="error">{error}</p>}
      {on === null && !error && <p className="muted small">Chargement…</p>}
      {on === true && !disabling && <div className="row gap12"><span className="text-green strong">✓ Activée</span><button type="button" className="btn btn-bordered btn-small" onClick={() => setDisabling(true)}>Désactiver</button></div>}
      {on === true && disabling && (<><p className="small">Saisis ton code actuel pour désactiver.</p><CodeForm label="Désactiver" onCancel={() => setDisabling(false)} run={async c => { await disableMfa(supabase, c); setDisabling(false); setOn(false) }} /></>)}
      {on === false && !setup && (<><p className="muted small">À chaque connexion, un code à 6 chiffres sera demandé en plus du mot de passe.</p><div><button type="button" className="btn btn-accent" onClick={() => { setError(null); setCopied(false); startEnroll(supabase).then(setSetup, e => setError(message(e))) }}>Activer</button></div></>)}
      {on === false && setup && (<>
        <p className="small">1. Scanne ce code avec ton application d’authentification (Google Authenticator, Mots de passe d’Apple…).<br />2. Saisis le code à 6 chiffres affiché.</p>
        <img src={setup.qr} alt="QR code à scanner" width={180} height={180} style={{ background: '#fff', padding: 8, borderRadius: 6 }} />
        <details className="small">
          <summary className="strong" style={{ cursor: 'pointer' }}>iPhone ou Mac : rien ne se passe après le scan ?</summary>
          <ol style={{ margin: '8px 0 0', paddingLeft: 18, lineHeight: 1.6 }}>
            <li>Dans l’app Mots de passe, touche « + » et enregistre ton compte : site <b>bantime.vercel.app</b>, ton e-mail et ton mot de passe. Passe cette étape s’il y est déjà.</li>
            <li>Ouvre ce compte, touche « Modifier », puis « Configurer un code ».</li>
            <li>Colle la clé ci-dessous et valide : un code à 6 chiffres s’affiche.</li>
          </ol>
        </details>
        <div className="row gap8 align-center wrap muted small"><span>Clé : <code style={{ userSelect: 'all', WebkitUserSelect: 'all', overflowWrap: 'anywhere' }}>{setup.secret}</code></span>
          <button type="button" className="btn btn-bordered btn-small" onClick={() => navigator.clipboard.writeText(setup.secret).then(() => setCopied(true), () => setError('Copie refusée : sélectionne la clé.'))}>{copied ? '✓ Copiée' : 'Copier la clé'}</button></div>
        <p className="muted tiny-11">Garde cet écran ouvert jusqu’à la fin : la clé change si tu recommences.</p>
        <CodeForm label="Activer" onCancel={() => setSetup(null)} run={async c => { await verifyCode(supabase, c, setup.id); setSetup(null); setOn(true) }} />
      </>)}
    </fieldset>
  )
}
