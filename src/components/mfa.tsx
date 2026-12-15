'use client'
import { useEffect, useState, type FormEvent } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { activeFactor, cleanCode, disableMfa, startEnroll, verifyCode } from '@/lib/mfa'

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

/** Après la connexion. Rechargement complet pour que le serveur lise la nouvelle session. */
export function MfaCodeForm({ to }: { to: string }) {
  return <CodeForm label="Valider" run={async (c) => { await verifyCode(createBrowserClient(), c); window.location.assign(to) }} />
}

/** Mon profil : activer ou désactiver la double authentification. */
export function MfaSettings() {
  const [on, setOn] = useState<boolean | null>(null)
  const [setup, setSetup] = useState<{ id: string; qr: string; secret: string } | null>(null)
  const [disabling, setDisabling] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { activeFactor(createBrowserClient()).then((f) => setOn(!!f), (e) => setError(message(e))) }, [])

  return (
    <div className="space-y-3 text-sm">
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {on === null && !error && <p className="text-muted-foreground">Chargement…</p>}
      {on === true && !disabling && <div className="flex flex-wrap items-center gap-3"><span className="font-medium text-green-700 dark:text-green-400">✓ Activée</span><Button type="button" variant="outline" size="sm" onClick={() => setDisabling(true)}>Désactiver</Button></div>}
      {on === true && disabling && (<><p>Saisis ton code actuel pour désactiver.</p><CodeForm label="Désactiver" onCancel={() => setDisabling(false)} run={async (c) => { await disableMfa(createBrowserClient(), c); setDisabling(false); setOn(false) }} /></>)}
      {on === false && !setup && (<><p className="text-muted-foreground">À chaque connexion, un code à 6 chiffres sera demandé en plus du mot de passe.</p><Button type="button" onClick={() => { setError(null); startEnroll(createBrowserClient()).then(setSetup, (e) => setError(message(e))) }}>Activer</Button></>)}
      {on === false && setup && (<>
        <ol className="list-decimal space-y-1 pl-5"><li>Scanne ce code avec ton application d’authentification (Mots de passe d’Apple, Google Authenticator…).</li><li>Saisis le code à 6 chiffres affiché.</li></ol>
        {/* eslint-disable-next-line @next/next/no-img-element -- image générée, pas un fichier */}
        <img src={setup.qr} alt="QR code à scanner" width={180} height={180} className="rounded bg-white p-2" />
        <p className="text-xs text-muted-foreground">Sans appareil photo, saisis cette clé : <code className="select-all break-all">{setup.secret}</code></p>
        <CodeForm label="Activer" onCancel={() => setSetup(null)} run={async (c) => { await verifyCode(createBrowserClient(), c, setup.id); setSetup(null); setOn(true) }} />
      </>)}
    </div>
  )
}
