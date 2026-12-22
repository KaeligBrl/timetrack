'use client'
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { createBrowserClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { passkeyAvailable, passkeyName } from '@/lib/passkey'
import { addLoginPasskey, passkeyCall, type LoginDevice } from '@/lib/passkey-login'

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))
const day = (s: string) => new Date(s).toLocaleDateString('fr-FR')
async function token() {
  const { data: { session } } = await createBrowserClient().auth.getSession()
  if (!session) throw new Error('Non connecté')
  return session.access_token
}

/** Mon profil : appareils qui peuvent se connecter sans mot de passe. */
export function LoginPasskeys({ user }: { user: { id: string; email: string } }) {
  const [devices, setDevices] = useState<LoginDevice[] | null>(null)
  const [name, setName] = useState<string | null>(null) // Touch ID ou Windows Hello, si l'appareil en a un
  const [adding, setAdding] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    try { setDevices((await passkeyCall<{ devices: LoginDevice[] }>({ action: 'list' }, await token())).devices) } catch (e) { setError(message(e)) }
  }, [])
  useEffect(() => { load(); passkeyAvailable().then((ok) => { if (ok) setName(passkeyName()) }) }, [load])

  async function add(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    try { await addLoginPasskey(await token(), user, password); setAdding(false); await load() } catch (err) { setError(message(err)) } finally { setPassword(''); setBusy(false) }
  }
  async function remove(id: string) {
    setError(null)
    try { await passkeyCall({ action: 'remove', id }, await token()); await load() } catch (e) { setError(message(e)) }
  }

  const here = devices?.some((d) => d.current)
  return (
    <div className="space-y-3 text-sm">
      {!devices && !error && <p className="text-muted-foreground">Chargement…</p>}
      {devices && devices.length > 0 && (
        <ul className="divide-y rounded-md border">
          {devices.map((d) => (
            <li key={d.id} className="flex items-center gap-3 px-3 py-2">
              <span className="min-w-0 flex-1"><span className="font-medium">{d.label || 'Appareil'}</span>{d.current && <span className="ml-2 text-xs font-medium text-green-700 dark:text-green-400">✓ Cet appareil</span>}
                <span className="block text-xs text-muted-foreground">Activé le {day(d.created_at)}{d.last_used_at ? `, utilisé le ${day(d.last_used_at)}` : ''}</span></span>
              <button type="button" className="text-xs text-destructive hover:underline" onClick={() => remove(d.id)}>Retirer</button>
            </li>
          ))}
        </ul>
      )}
      {devices && !here && !adding && (name
        ? <Button type="button" onClick={() => { setError(null); setAdding(true) }}>Activer {name} sur cet appareil</Button>
        : <p className="text-muted-foreground">Cet appareil ou ce navigateur ne propose ni Face ID, ni Touch ID, ni Windows Hello.</p>)}
      {adding && (
        <form onSubmit={add} className="max-w-md space-y-3">
          <label className="block space-y-1"><span>Mot de passe de ton compte Sheb’app</span><Input type="password" autoFocus required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <div className="flex gap-2"><Button type="submit" disabled={busy || !password}>{busy ? 'Vérification…' : 'Activer'}</Button><Button type="button" variant="outline" onClick={() => { setAdding(false); setPassword('') }}>Annuler</Button></div>
        </form>
      )}
      {error && <p role="alert" className="text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">À activer seulement sur ton téléphone ou ton ordinateur personnel ou de travail : toute personne qui peut le déverrouiller pourra se connecter à ta place. Changer ton mot de passe désactive tous les appareils.</p>
    </div>
  )
}
