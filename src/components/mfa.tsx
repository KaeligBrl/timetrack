'use client'
import { useEffect, useState, type FormEvent } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'
import { CodeBoxes, useCodeCheck } from '@/components/code-boxes'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { activeFactor, cleanCode, deviceAvailable, deviceFactor, deviceName, disableMfa, enrollDevice, removeDevice, startEnroll, verifyCode, verifyDevice } from '@/lib/mfa'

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
    <form onSubmit={submit} className="space-y-3">
      <Input aria-label="Code à 6 chiffres" autoFocus inputMode="numeric" autoComplete="one-time-code" placeholder="123456" className="max-w-40 text-center text-lg tracking-widest" value={code} onChange={(e) => setCode(cleanCode(e.target.value))} />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button type="submit" disabled={busy || code.length !== 6}>{busy ? 'Vérification…' : label}</Button>
        {onCancel && <Button type="button" variant="outline" onClick={onCancel}>Annuler</Button>}
      </div>
    </form>
  )
}

/** Après la connexion : validé tout seul au 6e chiffre. Rechargement complet pour que le serveur lise la nouvelle session. */
export function MfaCodeForm({ to }: { to: string }) {
  const { code, phase, error, busy, change, submit } = useCodeCheck((c) => verifyCode(createBrowserClient(), c), () => window.location.assign(to))
  const [device, setDevice] = useState<string | null>(null)
  const [deviceBusy, setDeviceBusy] = useState(false)
  const [deviceError, setDeviceError] = useState<string | null>(null)
  async function tryDevice(id: string) {
    setDeviceBusy(true); setDeviceError(null)
    try { await verifyDevice(createBrowserClient(), id); window.location.assign(to) } catch (e) { setDeviceError(message(e)); setDeviceBusy(false) }
  }
  useEffect(() => { deviceFactor(createBrowserClient()).then((id) => { setDevice(id) }, () => undefined) }, [])
  return (
    <form onSubmit={(e) => { e.preventDefault(); submit() }} className="space-y-5">
      {device && (<div className="space-y-2">
        <Button type="button" className="w-full" disabled={deviceBusy} onClick={() => tryDevice(device)}>{deviceBusy ? 'En attente…' : `Utiliser ${deviceName()}`}</Button>
        {deviceError && <p role="alert" className="text-center text-sm text-destructive">{deviceError}</p>}
        <p className="text-center text-xs text-muted-foreground">ou saisis le code à 6 chiffres</p>
      </div>)}
      <CodeBoxes value={code} phase={phase} invalid={!!error && !code} onChange={change} />
      {error && <p role="alert" className="text-center text-sm text-destructive">{error}</p>}
      <Button type="submit" className="w-full" disabled={busy || code.length !== 6}>Valider</Button>
    </form>
  )
}

/** Mon profil : activer ou désactiver la double authentification. */
export function MfaSettings() {
  const [on, setOn] = useState<boolean | null>(null)
  const [setup, setSetup] = useState<{ id: string; qr: string; secret: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const [disabling, setDisabling] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { activeFactor(createBrowserClient()).then((f) => setOn(!!f), (e) => setError(message(e))) }, [])

  return (
    <div className="space-y-3 text-sm">
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {on === null && !error && <p className="text-muted-foreground">Chargement…</p>}
      {on === true && !disabling && <div className="flex flex-wrap items-center gap-3"><span className="font-medium text-green-700 dark:text-green-400">✓ Activée</span><Button type="button" variant="outline" size="sm" onClick={() => setDisabling(true)}>Désactiver</Button></div>}
      {on === true && !disabling && <DeviceSettings />}
      {on === true && disabling && (<><p>Saisis ton code actuel pour désactiver.</p><CodeForm label="Désactiver" onCancel={() => setDisabling(false)} run={async (c) => { await disableMfa(createBrowserClient(), c); setDisabling(false); setOn(false) }} /></>)}
      {on === false && !setup && (<><p className="text-muted-foreground">À chaque connexion, un code à 6 chiffres sera demandé en plus du mot de passe.</p><Button type="button" onClick={() => { setError(null); setCopied(false); startEnroll(createBrowserClient()).then(setSetup, (e) => setError(message(e))) }}>Activer</Button></>)}
      {on === false && setup && (<>
        <ol className="list-decimal space-y-1 pl-5"><li>Scanne ce code avec ton application d’authentification (Google Authenticator, Mots de passe d’Apple…).</li><li>Saisis le code à 6 chiffres affiché.</li></ol>
        {/* eslint-disable-next-line @next/next/no-img-element -- image générée, pas un fichier */}
        <img src={setup.qr} alt="QR code à scanner" width={180} height={180} className="rounded bg-white p-2" />
        <details className="rounded-md border px-3 py-2">
          <summary className="cursor-pointer font-medium">iPhone ou Mac : rien ne se passe après le scan ?</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>Dans l’app Mots de passe, touche « + » et enregistre ton compte : site <b>bantime.vercel.app</b>, ton e-mail et ton mot de passe. Passe cette étape s’il y est déjà.</li>
            <li>Ouvre ce compte, touche « Modifier », puis « Configurer un code ».</li>
            <li>Colle la clé ci-dessous et valide : un code à 6 chiffres s’affiche.</li>
          </ol>
        </details>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span>Clé : <code className="select-all break-all">{setup.secret}</code></span>
          <Button type="button" variant="outline" size="sm" onClick={() => navigator.clipboard.writeText(setup.secret).then(() => setCopied(true), () => setError('Copie refusée : sélectionne la clé.'))}>{copied ? '✓ Copiée' : 'Copier la clé'}</Button></div>
        <p className="text-xs text-muted-foreground">Garde cet écran ouvert jusqu’à la fin : la clé change si tu recommences.</p>
        <CodeForm label="Activer" onCancel={() => setSetup(null)} run={async (c) => { await verifyCode(createBrowserClient(), c, setup.id); setSetup(null); setOn(true) }} />
      </>)}
    </div>
  )
}

/** Face ID / Touch ID / Windows Hello sur cet appareil, à la place du code. */
function DeviceSettings() {
  const [ok, setOk] = useState(false)
  const [id, setId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { deviceAvailable().then(setOk); deviceFactor(createBrowserClient()).then(setId, () => undefined) }, [])
  if (!ok) return null
  const name = deviceName()
  const run = async (f: () => Promise<void>) => { setBusy(true); setError(null); try { await f() } catch (e) { setError(message(e)) } setBusy(false) }
  return (
    <div className="space-y-2 rounded-md border p-3">
      {id ? (<div className="flex flex-wrap items-center gap-3"><span className="font-medium text-green-700 dark:text-green-400">✓ {name} activé sur cet appareil</span>
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => run(async () => { await removeDevice(createBrowserClient(), id); setId(null) })}>Retirer</Button></div>)
        : (<><p className="text-muted-foreground">Sur cet appareil, valide la connexion avec {name} au lieu du code. Le code reste possible en secours.</p>
          <Button type="button" size="sm" disabled={busy} onClick={() => run(async () => { const db = createBrowserClient(); await enrollDevice(db); setId(await deviceFactor(db)) })}>{busy ? 'En attente…' : `Utiliser ${name}`}</Button></>)}
      {error && <p role="alert" className="text-destructive">{error}</p>}
    </div>
  )
}
