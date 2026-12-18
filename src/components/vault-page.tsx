'use client'
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Lock, Mail, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { createBrowserClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { enablePasskey, passkeyAvailable, passkeyName, revealWithPasskey, savedPasskey, unlockWithPasskey } from '@/lib/passkey'
import { clock, lockNow, opened, secondsLeft, useVaultLock, withUnlock, type Unlocked } from '@/lib/vault-lock'
import { sortRowsBy } from '@/lib/todo'
import { SortTh, useColSort } from '@/components/todo-cells'
import { EVENT_LABELS, KINDS, PLATFORMS, SITE_TYPES, siblingSite, accessLabel, VAULT_COLS, accessMail, nextSiteType, sameClient, searchCredentials, vaultSortValue, type Credential, type CredentialInput, type Kind, type VaultCol, type VaultEvent, type VaultList, type VaultPerson, type VaultTeam } from '@/lib/vault'

const call = withUnlock(async <T,>(body: Record<string, unknown>): Promise<T> => {
  const { data: { session } } = await createBrowserClient().auth.getSession()
  if (!session) throw new Error('Non connecté')
  const res = await fetch('/api/vault', { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify(body) })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.error) throw Object.assign(new Error(data.error ?? `Erreur ${res.status}`), { locked: !!data.locked })
  return data as T
})

async function currentUser() {
  const { data: { session } } = await createBrowserClient().auth.getSession()
  if (!session) throw new Error('Non connecté')
  return { id: session.user.id, email: session.user.email ?? 'Sheb’app' }
}

const ICON_BTN = 'rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground'
const TYPE_COLORS: Record<string, string> = {
  vitrine: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300', ecommerce: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
  plateforme: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300',
}
const EMPTY: CredentialInput = { client_name: '', site_type: 'vitrine', platform: '', login_url: '', username: '', password: '', admin_username: '', admin_password: '' }
const SHOW_SECONDS = 30
const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', f)
    return () => window.removeEventListener('keydown', f)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()} className="max-h-[90vh] w-full max-w-md space-y-4 overflow-y-auto rounded-lg border bg-background p-6 shadow-lg">
        <h2 className="text-lg font-semibold">{title}</h2>
        {children}
      </div>
    </div>
  )
}

/** Redemande le mot de passe du compte, puis exécute `run`. */
function PasswordForm({ submitLabel, run, onClose }: { submitLabel: string; run: (accountPassword: string) => Promise<void>; onClose?: () => void }) {
  const [value, setValue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    try { await run(value) } catch (err) { setError(message(err)); setValue('') } finally { setBusy(false) }
  }
  return (
    <form onSubmit={submit} className="space-y-3">
      <label className="block space-y-1 text-sm"><span>Mot de passe de ton compte Sheb’app</span>
        <Input type="password" autoFocus required autoComplete="current-password" value={value} onChange={(e) => setValue(e.target.value)} /></label>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <div className="flex justify-end gap-2">
        {onClose && <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>}
        <Button type="submit" disabled={busy || !value}>{busy ? 'Vérification…' : submitLabel}</Button>
      </div>
    </form>
  )
}

/** Vérifie la personne, puis montre le mot de passe ou, avec `mail`, ouvre la messagerie. */
function RevealDialog({ item, kind, mail = false, devices, onClose }: { item: Credential; kind: Kind; mail?: boolean; devices: string[]; onClose: () => void }) {
  const [touch, setTouch] = useState(false)
  const [touchError, setTouchError] = useState<string | null>(null)
  const openMail = useCallback((password: string) => { window.location.href = accessMail(item, password).url }, [item])
  const got = useCallback((password: string) => { setSecret(password); if (mail) openMail(password) }, [mail, openMail])
  const asked = useRef(false)
  const askTouch = useCallback(async () => {
    setTouchError(null)
    try {
      const saved = savedPasskey((await currentUser()).id, devices)
      setTouch(!!saved)
      if (saved) got(await revealWithPasskey(call, saved, item.id, kind, mail))
    } catch (e) { setTouchError(message(e)) }
  }, [devices, item, kind, mail, got])
  useEffect(() => { if (!asked.current) { asked.current = true; askTouch() } }, [askTouch])
  const [secret, setSecret] = useState<string | null>(null)
  const [left, setLeft] = useState(SHOW_SECONDS)
  const [copied, setCopied] = useState<string | null>(null)
  useEffect(() => {
    if (secret === null) return
    if (left <= 0) { onClose(); return }
    const t = setTimeout(() => setLeft((l) => l - 1), 1000)
    return () => clearTimeout(t)
  }, [secret, left, onClose])
  return (
    <Dialog title={[mail ? `Envoyer ses accès à ${item.client_name}` : item.client_name, accessLabel(item), mail ? '' : `identifiant ${kind}`].filter(Boolean).join(' · ')} onClose={onClose}>
      {secret === null ? (<>
        {touch && <div className="flex items-center gap-2 text-sm"><span role={touchError ? 'alert' : undefined} className={`flex-1 ${touchError ? 'text-destructive' : 'text-muted-foreground'}`}>{touchError ?? `Utilise ${passkeyName()}, ou saisis ton mot de passe.`}</span>{touchError && <Button type="button" variant="outline" size="sm" onClick={askTouch}>Réessayer</Button>}</div>}
        <PasswordForm submitLabel={mail ? 'Préparer l’e-mail' : 'Voir le mot de passe'} onClose={onClose} run={async (p) => { got((await call<{ password: string }>({ action: 'reveal', id: item.id, kind, mail, account_password: p })).password) }} />
      </>) : mail ? (<>
        <p className="text-sm">Ta messagerie s’ouvre avec le message prêt. Ajoute l’adresse du client, relis, puis envoie.</p>
        <p className="text-xs text-muted-foreground">Le mot de passe y est écrit en clair : vérifie bien le destinataire.</p>
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex-1 text-xs text-muted-foreground">{copied ?? 'Rien ne s’ouvre ?'}</span>
          <Button type="button" variant="outline" onClick={() => navigator.clipboard.writeText(accessMail(item, secret).body).then(() => setCopied('✓ Message copié'), () => setCopied('Copie refusée'))}>Copier le message</Button>
          <Button type="button" onClick={() => openMail(secret)}>Rouvrir l’e-mail</Button>
        </div>
      </>) : (<>
        <p className="select-all break-all rounded-md border bg-muted px-3 py-2 font-mono">{secret}</p>
        <div className="flex items-center gap-2">
          <span className="flex-1 text-xs text-muted-foreground">{copied ?? `Masqué dans ${left} s`}</span>
          <Button type="button" variant="outline" onClick={onClose}>Masquer</Button>
          <Button type="button" onClick={() => navigator.clipboard.writeText(secret).then(() => setCopied('✓ Copié dans le presse-papiers'), () => setCopied('Copie refusée : sélectionne le texte'))}>Copier</Button>
        </div>
      </>)}
    </Dialog>
  )
}

function EditDialog({ initial, saved, clients, items, onClose, onSaved }: { initial: CredentialInput; saved?: Credential; clients: string[]; items: Credential[]; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState(initial)
  const sibling = siblingSite(items, v.client_name, v.site_type, v.id)
  // Nouveau site : même adresse proposée d'office ; site existant : cochée si c'est déjà la même
  const [same, setSame] = useState(() => { const s = siblingSite(items, initial.client_name, initial.site_type, initial.id); return !!s && (!initial.id || initial.login_url === s.url) })
  const proposed = !v.id && sibling ? sibling.url : ''
  useEffect(() => { if (proposed) setSame(true) }, [proposed]) // type ou client changé sur un nouvel accès
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Kind>('client')
  const k = KINDS.find((x) => x.key === tab)!
  const set = (patch: Partial<CredentialInput>) => setV((x) => ({ ...x, ...patch }))
  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true); setError(null)
    try { await call({ action: 'save', ...v, login_url: sibling && same ? sibling.url : v.login_url }); onSaved() } catch (err) { setError(message(err)); setBusy(false) }
  }
  return (
    <Dialog title={v.id ? 'Modifier l’identifiant' : 'Nouvel identifiant'} onClose={onClose}>
      <form onSubmit={submit} autoComplete="off" className="space-y-3 text-sm">
        <label className="block space-y-1"><span>Client *</span><Input autoFocus required list="vault-clients" value={v.client_name} onChange={(e) => set({ client_name: e.target.value })} /></label>
        <datalist id="vault-clients">{clients.map((c) => <option key={c} value={c} />)}</datalist>
        <div className="space-y-1"><span>Type</span>
          <div role="group" aria-label="Type" className="flex rounded-md bg-muted p-0.5">
            {SITE_TYPES.map((t) => <button key={t.key} type="button" aria-pressed={v.site_type === t.key} onClick={() => set({ site_type: v.site_type === t.key ? '' : t.key })} className={`flex-1 rounded px-2 py-1.5 text-sm font-medium ${v.site_type === t.key ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>{t.label}</button>)}
          </div>
        </div>
        {v.site_type === 'plateforme' && (<>
          <label className="block space-y-1"><span>Nom de la plateforme *</span><Input required autoFocus list="vault-platforms" placeholder="Instagram, Facebook, Google…" value={v.platform} onChange={(e) => set({ platform: e.target.value })} /></label>
          <datalist id="vault-platforms">{PLATFORMS.map((p) => <option key={p} value={p} />)}</datalist>
        </>)}
        {sibling && <label className="flex items-center gap-2"><input type="checkbox" className="size-4" checked={same} onChange={(e) => setSame(e.target.checked)} /><span>Même URL que {sibling.label} <span className="text-muted-foreground">({sibling.url.replace(/^https?:\/\//, '')})</span></span></label>}
        {!(sibling && same) && (<label className="block space-y-1"><span>Adresse de connexion</span><Input placeholder={v.site_type === 'plateforme' ? 'https://www.instagram.com' : 'https://site.fr/wp-admin'} value={v.login_url} onChange={(e) => set({ login_url: e.target.value })} /></label>)}
        <div role="tablist" className="flex rounded-md bg-muted p-0.5">
          {KINDS.map((x) => <button key={x.key} type="button" role="tab" aria-selected={tab === x.key} onClick={() => setTab(x.key)} className={`flex-1 rounded px-2 py-1.5 text-sm font-medium ${tab === x.key ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}>{x.label}{(v[x.pass] || saved?.[x.has]) && ' ✓'}</button>)}
        </div>
        <label className="block space-y-1"><span>Identifiant</span><Input key={k.user} autoComplete="off" value={v[k.user]} onChange={(e) => set({ [k.user]: e.target.value })} /></label>
        <label className="block space-y-1"><span>Mot de passe</span><Input key={k.pass} type="password" autoComplete="new-password" placeholder={saved?.[k.has] ? 'Laisser vide pour ne pas le changer' : ''} value={v[k.pass]} onChange={(e) => set({ [k.pass]: e.target.value })} /></label>
        {saved && <button type="button" disabled={busy} className="text-xs text-muted-foreground hover:underline" onClick={() => { setBusy(true); call({ action: 'swap', id: saved.id }).then(onSaved, (e) => { setError(message(e)); setBusy(false) }) }}>⇄ Échanger client et admin</button>}
        {error && <p role="alert" className="text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Annuler</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</Button>
        </div>
      </form>
    </Dialog>
  )
}

/** Responsable : accès + historique. Autres membres : historique seul. */
function TeamDialog({ manager, onClose }: { manager: boolean; onClose: () => void }) {
  const [team, setTeam] = useState<VaultTeam | null>(null)
  const [adding, setAdding] = useState<VaultPerson | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(() => call<VaultTeam>({ action: 'team' }).then(setTeam, (e) => setError(message(e))), [])
  useEffect(() => { if (manager) load() }, [manager, load])
  if (adding) return (
    <Dialog title={`Donner l’accès à ${adding.name}`} onClose={() => setAdding(null)}>
      <p className="text-sm text-muted-foreground">Cette personne pourra voir les identifiants de tous les clients.</p>
      <PasswordForm submitLabel="Donner l’accès" onClose={() => setAdding(null)} run={async (p) => { await call({ action: 'add_member', user_id: adding.id, account_password: p }); setAdding(null); load() }} />
    </Dialog>
  )
  return (
    <Dialog title={manager ? 'Accès au coffre' : 'Historique du coffre'} onClose={onClose}>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {manager && !team && !error && <p className="text-sm text-muted-foreground">Chargement…</p>}
      {team && (<>
        <ul className="divide-y text-sm">
          {team.people.map((p) => (
            <li key={p.id} className="flex items-center gap-2 py-2">
              <span className="min-w-0 flex-1 break-words">{p.name}</span>
              {p.is_manager ? <span className="text-xs text-muted-foreground">Responsable</span>
                : p.member ? <button type="button" className="text-xs text-destructive hover:underline" onClick={() => call({ action: 'remove_member', user_id: p.id }).then(load, (e) => setError(message(e)))}>Retirer l’accès</button>
                : <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => setAdding(p)}>Donner l’accès</button>}
            </li>
          ))}
        </ul>
      </>)}
      <History refresh={team} initialOpen={!manager} />
      <div className="flex justify-end"><Button type="button" variant="outline" onClick={onClose}>Fermer</Button></div>
    </Dialog>
  )
}

/** Accordéon chargé à l'ouverture ; `refresh` change après chaque action. */
function History({ refresh, initialOpen }: { refresh: unknown; initialOpen: boolean }) {
  const [open, setOpen] = useState(initialOpen)
  const [events, setEvents] = useState<VaultEvent[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (open) call<{ history: VaultEvent[] }>({ action: 'history' }).then((r) => { setEvents(r.history); setError(null) }, (e) => setError(message(e)))
  }, [open, refresh])
  return (
    <div className="space-y-2">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="text-sm font-medium text-muted-foreground hover:text-foreground">{open ? '▾' : '▸'} Historique</button>
      {open && error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {open && !events && !error && <p className="text-sm text-muted-foreground">Chargement…</p>}
      {open && events && (events.length === 0 ? <p className="text-sm text-muted-foreground">Aucune action pour le moment.</p> : (
        <ul className="max-h-72 space-y-1 overflow-y-auto text-sm text-muted-foreground">
          {events.map((h) => <li key={h.id}>{new Date(h.created_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })} · <b>{h.user_name}</b> {EVENT_LABELS[h.action] ?? h.action} {h.target}</li>)}
        </ul>
      ))}
    </div>
  )
}

/** Page verrouillée : mot de passe du compte, ou Touch ID / Windows Hello si cet appareil est activé. */
function LockScreen({ devices }: { devices: string[] | null }) {
  const [available, setAvailable] = useState(false)
  const [saved, setSaved] = useState<ReturnType<typeof savedPasskey>>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let gone = false
    Promise.all([passkeyAvailable(), currentUser()]).then(([a, u]) => { if (!gone) { setAvailable(a); setSaved(a ? savedPasskey(u.id, devices) : null) } }, () => undefined)
    return () => { gone = true }
  }, [devices])
  async function touch() {
    if (!saved) return
    setBusy(true); setError(null)
    try { opened(await unlockWithPasskey(call, saved)) } catch (e) { setError(message(e)); setBusy(false) }
  }
  return (
    <div className="mx-auto mt-10 w-full max-w-sm space-y-4 rounded-lg border bg-background p-6">
      <div className="space-y-2 text-center">
        <span className="inline-flex size-12 items-center justify-center rounded-full bg-muted"><Lock className="size-5" aria-hidden="true" /></span>
        <h2 className="text-lg font-semibold">Page verrouillée</h2>
        <p className="text-sm text-muted-foreground">Confirme que c’est bien toi. La page se reverrouille toute seule après 5 minutes sans activité.</p>
      </div>
      {saved && (<>
        <Button type="button" className="w-full" disabled={busy} onClick={touch}>{busy ? 'Vérification…' : `Déverrouiller avec ${passkeyName()}`}</Button>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <p className="text-center text-xs text-muted-foreground">ou avec ton mot de passe</p>
      </>)}
      <PasswordForm submitLabel="Déverrouiller" run={async (p) => opened(await call<Unlocked>({ action: 'unlock', account_password: p }))} />
      {available && devices && !saved && <p className="text-xs text-muted-foreground">Pour utiliser {passkeyName()} la prochaine fois, déverrouille puis clique sur « Activer {passkeyName()} ».</p>}
    </div>
  )
}

/** Coffre des identifiants clients : le mot de passe n'est jamais chargé avec la liste. */
export function VaultPage({ clients }: { clients: string[] }) {
  const left = useVaultLock(call)
  const locked = left === 0
  const [status, setStatus] = useState<VaultList | null>(null) // accès et appareils, sans aucun identifiant
  const [data, setData] = useState<VaultList | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [reveal, setReveal] = useState<{ item: Credential; kind: Kind; mail?: boolean } | null>(null)
  const [edit, setEdit] = useState<CredentialInput | null>(null)
  const [team, setTeam] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  useEffect(() => {
    if (!copiedId) return
    const t = setTimeout(() => setCopiedId(null), 2500)
    return () => clearTimeout(t)
  }, [copiedId])
  const [confirmDel, setConfirmDel] = useState<string | null>(null)
  const [touchOk, setTouchOk] = useState(false)
  const [touchOn, setTouchOn] = useState(false)
  const [touchSetup, setTouchSetup] = useState(false)
  const closeSetup = useCallback(() => setTouchSetup(false), [])
  useEffect(() => { passkeyAvailable().then(setTouchOk) }, [])
  useEffect(() => { currentUser().then((u) => setTouchOn(!!savedPasskey(u.id, data?.devices ?? [])), () => undefined) }, [data])
  const closeReveal = useCallback(() => setReveal(null), [])
  const load = useCallback(() => call<VaultList>({ action: 'list' }).then((d) => { if (secondsLeft()) { setData(d); setStatus({ ...d, items: [] }); setError(null) } }, (e) => { if (secondsLeft()) setError(message(e)) }), [])
  useEffect(() => { call<VaultList>({ action: 'status' }).then(setStatus, (e) => setError(message(e))) }, [])
  useEffect(() => {
    setError(null)
    if (!locked) { load(); return }
    // Verrouillée : plus rien en mémoire ni à l'écran, sauf une saisie en cours, masquée jusqu'au déverrouillage
    setData(null); setReveal(null); setTeam(false); setTouchSetup(false); setConfirmDel(null); setQ('')
  }, [locked, load])
  const [sort, changeSort] = useColSort<VaultCol>('shebapp_vault_sort')
  const rows = sortRowsBy(searchCredentials(data?.items ?? [], q), sort, vaultSortValue)
  const countClients = (list: Credential[]) => new Set(list.map((i) => i.client_name.trim().toLowerCase())).size
  const clientCount = countClients(data?.items ?? []), shownClients = countClients(rows)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="mr-auto">
          <h1 className="flex items-center gap-2 text-2xl font-semibold">Identifiants
            {data?.access && !locked && <span className="rounded-full bg-primary/10 px-2.5 py-0.5 text-sm font-semibold text-primary" title={`${data.items.length} accès en tout`}>{q ? `${shownClients} / ${clientCount}` : clientCount} client{clientCount > 1 ? 's' : ''}</span>}
          </h1>
          <p className="text-sm text-muted-foreground">Accès des clients : sites, réseaux sociaux et autres plateformes.{data?.access && !locked && data.items.length > 0 && ` ${data.items.length} accès en tout.`}</p>
        </div>
        {!locked && data?.access && (<>
          <Button type="button" variant="outline" title="Verrouiller maintenant" onClick={() => lockNow(call)}><Lock className="size-4" aria-hidden="true" /> Verrouiller <span className="tabular-nums text-muted-foreground">{clock(left)}</span></Button>
          <Button type="button" variant="outline" onClick={() => setTeam(true)}>{data.is_manager ? 'Accès' : 'Historique'}</Button>
          <Button type="button" onClick={() => setEdit(EMPTY)}><Plus className="size-4" aria-hidden="true" /> Nouvel identifiant</Button>
        </>)}
      </div>
      {!locked && data?.access && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input aria-label="Rechercher" placeholder="Rechercher un client, un site, Instagram…" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
          </div>
          <span className="flex-1" />
          {touchOk && !touchOn && <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => setTouchSetup(true)}>Activer {passkeyName()}</button>}
          {data.devices.length > 0 && <button type="button" className="text-xs text-muted-foreground hover:underline" title="Retire Touch ID et Windows Hello de tous tes appareils ; le mot de passe sera redemandé" onClick={() => call({ action: 'remove_devices' }).then(load, (e) => setError(message(e)))}>Désactiver Touch ID / Windows Hello partout</button>}
        </div>
      )}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {!error && !locked && !data && <p className="text-sm text-muted-foreground">Chargement…</p>}
      {status && !status.access && <p className="rounded-md border p-6 text-sm text-muted-foreground">Tu n’as pas accès au coffre. Demande au responsable du coffre de t’ajouter.</p>}
      {locked && status?.access !== false && <LockScreen devices={status?.devices ?? null} />}
      {!locked && data?.access && (
        <div className="overflow-x-auto rounded-lg border bg-card">
          <table className="w-full min-w-[860px] text-sm">
            <thead><tr className="border-b bg-muted/50 text-left text-muted-foreground">{VAULT_COLS.map(([k, l]) => <SortTh key={k} label={l} k={k} sort={sort} onSort={changeSort} className="px-4" />)}<th /></tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={6} className="p-8 text-center text-muted-foreground">{q ? 'Aucun résultat.' : 'Aucun identifiant pour le moment.'}</td></tr>}
              {rows.map((c, i) => {
                const first = i === 0 || !sameClient(rows[i - 1].client_name, c.client_name)
                return (
                <tr key={c.id} className={`hover:bg-muted/30 ${first && i > 0 ? 'border-t' : ''}`}>
                  <td className="px-4 py-2.5 align-top font-medium">{first && (<>
                    <div>{c.client_name}</div>
                    <button type="button" className="mt-0.5 inline-flex items-center gap-1 text-xs font-normal text-muted-foreground hover:text-primary" onClick={() => setEdit({ ...EMPTY, client_name: c.client_name, site_type: nextSiteType(data.items, c.client_name) })}><Plus className="size-3" aria-hidden="true" />Ajouter un identifiant</button>
                  </>)}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 align-top">{c.site_type ? <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${TYPE_COLORS[c.site_type]}`}>{accessLabel(c)}</span> : <span className="text-muted-foreground">—</span>}</td>
                  <td className="max-w-56 truncate px-4 py-2.5 align-top">{c.login_url && <a href={c.login_url} target="_blank" rel="noopener noreferrer" title={c.login_url} className="text-primary hover:underline">{c.login_url.replace(/^https?:\/\//, '')}</a>}</td>
                  {KINDS.map((k) => (
                    <td key={k.key} className="px-4 py-2.5 align-top">
                      {c[k.has] ? (<>
                        {c[k.user] && <div><button type="button" title="Copier l’identifiant" className="text-left hover:underline" onClick={() => navigator.clipboard.writeText(c[k.user]).then(() => setCopiedId(c.id + k.key)).catch(() => setError('Copie refusée par le navigateur.'))}>{c[k.user]}</button></div>}
                        <div className="whitespace-nowrap"><span className="mr-2 text-muted-foreground">••••••••</span><button type="button" className="text-xs font-medium text-primary hover:underline" onClick={() => setReveal({ item: c, kind: k.key })}>Voir</button></div>
                        {copiedId === c.id + k.key && <span role="status" className="text-xs font-medium text-green-600 dark:text-green-400">✓ Copié dans le presse-papiers</span>}
                      </>) : <span className="text-muted-foreground">—</span>}
                    </td>
                  ))}
                  <td className="whitespace-nowrap px-3 py-2 text-right align-top text-xs">
                    {confirmDel === c.id ? (<>
                      <span className="mr-2 text-destructive">Supprimer définitivement ?</span>
                      <button type="button" className="mr-2 font-medium text-destructive hover:underline" onClick={() => { setConfirmDel(null); call({ action: 'delete', id: c.id }).then(load, (e) => setError(message(e))) }}>Oui</button>
                      <button type="button" className="text-muted-foreground hover:underline" onClick={() => setConfirmDel(null)}>Non</button>
                    </>) : (<>
                      <span className="inline-flex gap-0.5">
                        {c.has_client && <button type="button" aria-label={`Envoyer ses accès par e-mail à ${c.client_name}`} title="Envoyer les accès au client par e-mail" className={ICON_BTN} onClick={() => setReveal({ item: c, kind: 'client', mail: true })}><Mail className="size-4" /></button>}
                        <button type="button" aria-label="Modifier" title="Modifier" className={ICON_BTN} onClick={() => setEdit({ id: c.id, client_name: c.client_name, site_type: c.site_type, platform: c.platform ?? '', login_url: c.login_url, username: c.username, password: '', admin_username: c.admin_username, admin_password: '' })}><Pencil className="size-4" /></button>
                        <button type="button" aria-label="Supprimer" title="Supprimer" className={`${ICON_BTN} hover:text-destructive`} onClick={() => setConfirmDel(c.id)}><Trash2 className="size-4" /></button>
                      </span>
                    </>)}
                  </td>
                </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {!locked && touchSetup && <Dialog title={`Activer ${passkeyName()} sur cet appareil`} onClose={closeSetup}><p className="text-sm text-muted-foreground">Ensuite, {passkeyName()} remplacera ton mot de passe pour déverrouiller la page et voir un identifiant, dans ce navigateur.</p><PasswordForm submitLabel="Activer" onClose={closeSetup} run={async (p) => { await enablePasskey(call, await currentUser(), p); closeSetup(); load() }} /></Dialog>}
      {!locked && reveal && <RevealDialog item={reveal.item} kind={reveal.kind} mail={reveal.mail} devices={data?.devices ?? []} onClose={closeReveal} />}
      {edit && <div hidden={locked}><EditDialog initial={edit} saved={data?.items.find((i) => i.id === edit.id)} clients={clients} items={data?.items ?? []} onClose={() => { if (!locked) setEdit(null) }} onSaved={() => { setEdit(null); load() }} /></div>}
      {!locked && team && <TeamDialog manager={!!data?.is_manager} onClose={() => setTeam(false)} />}
    </div>
  )
}
