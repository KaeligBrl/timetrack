import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { loginColor } from '../lib/api'
import { CodeBoxes, useCodeCheck } from './code-boxes'
import { accentStyle } from './ui'
import { supabase } from '../lib/supabase'
import { activeFactor, cleanCode, deviceAvailable, deviceFactor, deviceName, disableMfa, enrollDevice, needsCode, removeDevice, startEnroll, verifyCode, verifyDevice } from '../lib/mfa'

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

/** Écran du code après la connexion : validé tout seul au 6e chiffre. */
function CodeScreen({ onOk }: { onOk: () => void }) {
  const { code, phase, error, busy, change, submit } = useCodeCheck(c => verifyCode(supabase, c), onOk)
  const [email, setEmail] = useState('')
  const [color, setColor] = useState<string | null>(null)
  const [device, setDevice] = useState<string | null>(null)
  const [deviceBusy, setDeviceBusy] = useState(false)
  const [deviceError, setDeviceError] = useState<string | null>(null)
  async function tryDevice(id: string) {
    setDeviceBusy(true); setDeviceError(null)
    try { await verifyDevice(supabase, id); onOk() } catch (e) { setDeviceError(message(e)); setDeviceBusy(false) }
  }
  useEffect(() => { deviceFactor(supabase).then(id => { setDevice(id) }, () => undefined) }, [])
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { const e = data.session?.user.email ?? ''; setEmail(e); return loginColor(e) }).then(setColor, () => undefined)
  }, [])
  return (
    <div className="login-screen">
      <form className="login-card code-card" style={accentStyle(color)} onSubmit={e => { e.preventDefault(); submit() }}>
        <img className="login-logo-icon" src="/icon.png" alt="" />
        <h2>Vérification</h2>
        <p className="muted small">Ouvre ton application d’authentification et saisis le code à 6 chiffres de Sheb’app.</p>
        {device && (<>
          <button type="button" className="btn btn-accent btn-block" disabled={deviceBusy} onClick={() => tryDevice(device)}>{deviceBusy ? 'En attente…' : `Utiliser ${deviceName()}`}</button>
          {deviceError && <p role="alert" className="error">{deviceError}</p>}
          <p className="muted tiny-11">ou saisis le code à 6 chiffres</p>
        </>)}
        <CodeBoxes value={code} phase={phase} invalid={!!error && !code} onChange={change} />
        {error && <p role="alert" className="error">{error}</p>}
        <button type="submit" className="btn btn-accent btn-block" disabled={busy || code.length !== 6}>Valider</button>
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
      {on === true && !disabling && <DeviceSettings />}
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

/** Windows Hello sur cet appareil, à la place du code (pas dans l'app Mac). */
function DeviceSettings() {
  const [ok, setOk] = useState(false)
  const [id, setId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { deviceAvailable().then(setOk); deviceFactor(supabase).then(setId, () => undefined) }, [])
  if (!ok) return null
  const name = deviceName()
  const run = async (f: () => Promise<void>) => { setBusy(true); setError(null); try { await f() } catch (e) { setError(message(e)) } setBusy(false) }
  return (
    <div className="stack12">
      {id ? (<div className="row gap12"><span className="text-green strong">✓ {name} activé sur cet appareil</span>
        <button type="button" className="btn btn-bordered btn-small" disabled={busy} onClick={() => run(async () => { await removeDevice(supabase, id); setId(null) })}>Retirer</button></div>)
        : (<><p className="muted small">Sur cet appareil, valide la connexion avec {name} au lieu du code. Le code reste possible en secours.</p>
          <div><button type="button" className="btn btn-accent btn-small" disabled={busy} onClick={() => run(async () => { await enrollDevice(supabase); setId(await deviceFactor(supabase)) })}>{busy ? 'En attente…' : `Utiliser ${name}`}</button></div></>)}
      {error && <p role="alert" className="error">{error}</p>}
    </div>
  )
}
