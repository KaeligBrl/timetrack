import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { openUrl } from '@tauri-apps/plugin-opener'
import { vaultCall as call } from '../lib/api'
import { Field, Modal } from '../components/ui'
import { enableTouchId, revealWithTouchId, savedTouchId, touchIdAvailable, touchName, unlockWithTouchId } from '../lib/touchid'
import { clock, lockNow, opened, secondsLeft, useVaultLock, type Unlocked } from '../lib/vault-lock'
import { sortRowsBy } from '../lib/todo'
import { SortTh, useColSort } from '../components/TodoCells'
import { EVENT_LABELS, KINDS, PLATFORMS, SITE_TYPES, siblingSite, accessLabel, VAULT_COLS, accessMail, nextSiteType, sameClient, searchCredentials, vaultSortValue, type Credential, type CredentialInput, type Kind, type VaultCol, type VaultEvent, type VaultList, type VaultPerson, type VaultTeam } from '../lib/vault'


const EMPTY: CredentialInput = { client_name: '', site_type: 'vitrine', platform: '', login_url: '', username: '', password: '', admin_username: '', admin_password: '' }
const SHOW_SECONDS = 30
const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return <Modal open onClose={onClose}><div className="stack12 vault-dialog"><h3>{title}</h3>{children}</div></Modal>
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
    <form onSubmit={submit} className="stack12">
      <Field label={'Mot de passe de ton compte Sheb’app'}><input className="input" type="password" autoFocus required autoComplete="current-password" value={value} onChange={(e) => setValue(e.target.value)} /></Field>
      {error && <p role="alert" className="error">{error}</p>}
      <div className="confirm-actions">
        {onClose && <button type="button" className="btn btn-bordered" onClick={onClose}>Annuler</button>}
        <button type="submit" className="btn btn-accent" disabled={busy || !value}>{busy ? 'Vérification…' : submitLabel}</button>
      </div>
    </form>
  )
}

/** Vérifie la personne, puis montre le mot de passe ou, avec `mail`, ouvre la messagerie. */
function RevealDialog({ item, kind, mail = false, devices, onClose }: { item: Credential; kind: Kind; mail?: boolean; devices: string[]; onClose: () => void }) {
  const [touch, setTouch] = useState<'loading' | 'ready' | 'off'>('loading')
  const [touchError, setTouchError] = useState<string | null>(null)
  const [mailError, setMailError] = useState<string | null>(null)
  const openMail = useCallback((password: string) => { openUrl(accessMail(item, password).url).catch((e) => setMailError(message(e))) }, [item])
  const got = useCallback((password: string) => { setSecret(password); if (mail) openMail(password) }, [mail, openMail])
  const asked = useRef(false)
  const askTouch = useCallback(async () => {
    const saved = (await touchIdAvailable()) ? await savedTouchId(devices) : null
    setTouch(saved ? 'ready' : 'off')
    if (!saved) return
    setTouchError(null)
    try { got(await revealWithTouchId(saved, item, kind, mail)) } catch (e) { setTouchError(message(e)) }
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
        {touch === 'ready' && <div className="row gap8"><span className={touchError ? 'error' : 'muted small'} style={{ flex: 1 }}>{touchError ?? `Utilise ${touchName}, ou saisis ton mot de passe.`}</span>{touchError && <button type="button" className="btn btn-bordered" onClick={askTouch}>Réessayer {touchName}</button>}</div>}
        <PasswordForm submitLabel={mail ? 'Préparer l’e-mail' : 'Voir le mot de passe'} onClose={onClose} run={async (p) => { got((await call<{ password: string }>({ action: 'reveal', id: item.id, kind, mail, account_password: p })).password) }} />
      </>) : mail ? (<>
        <p className="small">Ta messagerie s’ouvre avec le message prêt. Ajoute l’adresse du client, relis, puis envoie.</p>
        <p className="muted small">Le mot de passe y est écrit en clair : vérifie bien le destinataire.</p>
        {mailError && <p role="alert" className="error">{mailError}</p>}
        <div className="row gap8">
          <span className="muted small" style={{ flex: 1 }}>{copied ?? 'Rien ne s’ouvre ?'}</span>
          <button type="button" className="btn btn-bordered" onClick={() => navigator.clipboard.writeText(accessMail(item, secret).body).then(() => setCopied('✓ Message copié'), () => setCopied('Copie refusée'))}>Copier le message</button>
          <button type="button" className="btn btn-accent" onClick={() => openMail(secret)}>Rouvrir l’e-mail</button>
        </div>
      </>) : (<>
        <p className="vault-secret">{secret}</p>
        <div className="row gap8">
          <span className="muted small" style={{ flex: 1 }}>{copied ?? `Masqué dans ${left} s`}</span>
          <button type="button" className="btn btn-bordered" onClick={onClose}>Masquer</button>
          <button type="button" className="btn btn-accent" onClick={() => navigator.clipboard.writeText(secret).then(() => setCopied('✓ Copié dans le presse-papiers'), () => setCopied('Copie refusée : sélectionne le texte'))}>Copier</button>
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
      <form onSubmit={submit} autoComplete="off" className="stack12">
        <Field label={'Client *'}><input className="input" autoFocus required list="vault-clients" value={v.client_name} onChange={(e) => set({ client_name: e.target.value })} /></Field>
        <datalist id="vault-clients">{clients.map((c) => <option key={c} value={c} />)}</datalist>
        <Field label="Type">
          <div role="group" aria-label="Type" className="segmented segmented-wide">
            {SITE_TYPES.map((t) => <button key={t.key} type="button" aria-pressed={v.site_type === t.key} className={v.site_type === t.key ? 'on' : ''} onClick={() => set({ site_type: v.site_type === t.key ? '' : t.key })}>{t.label}</button>)}
          </div>
        </Field>
        {v.site_type === 'plateforme' && (<>
          <Field label="Nom de la plateforme *"><input className="input" required autoFocus list="vault-platforms" placeholder="Instagram, Facebook, Google…" value={v.platform} onChange={(e) => set({ platform: e.target.value })} /></Field>
          <datalist id="vault-platforms">{PLATFORMS.map((p) => <option key={p} value={p} />)}</datalist>
        </>)}
        {sibling && <label className="row gap8 align-center small" style={{ cursor: 'pointer' }}><input type="checkbox" checked={same} onChange={(e) => setSame(e.target.checked)} /><span>Même URL que {sibling.label} <span className="muted">({sibling.url.replace(/^https?:\/\//, '')})</span></span></label>}
        {!(sibling && same) && (<Field label={'Adresse de connexion'}><input className="input" placeholder={v.site_type === 'plateforme' ? 'https://www.instagram.com' : 'https://site.fr/wp-admin'} value={v.login_url} onChange={(e) => set({ login_url: e.target.value })} /></Field>)}
        <div role="tablist" className="segmented segmented-wide">
          {KINDS.map((x) => <button key={x.key} type="button" role="tab" aria-selected={tab === x.key} className={tab === x.key ? 'on' : ''} onClick={() => setTab(x.key)}>{x.label}{(v[x.pass] || saved?.[x.has]) && ' ✓'}</button>)}
        </div>
        <Field label="Identifiant"><input key={k.user} className="input" autoComplete="off" value={v[k.user]} onChange={(e) => set({ [k.user]: e.target.value })} /></Field>
        <Field label="Mot de passe"><input key={k.pass} className="input" type="password" autoComplete="new-password" placeholder={saved?.[k.has] ? 'Laisser vide pour ne pas le changer' : ''} value={v[k.pass]} onChange={(e) => set({ [k.pass]: e.target.value })} /></Field>
        {saved && <button type="button" disabled={busy} className="link-muted" style={{ alignSelf: 'flex-start' }} onClick={() => { setBusy(true); call({ action: 'swap', id: saved.id }).then(onSaved, (e) => { setError(message(e)); setBusy(false) }) }}>⇄ Échanger client et admin</button>}
        {error && <p role="alert" className="error">{error}</p>}
        <div className="confirm-actions">
          <button type="button" className="btn btn-bordered" onClick={onClose}>Annuler</button>
          <button type="submit" className="btn btn-accent" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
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
      <p className="muted small">Cette personne pourra voir les identifiants de tous les clients.</p>
      <PasswordForm submitLabel="Donner l’accès" onClose={() => setAdding(null)} run={async (p) => { await call({ action: 'add_member', user_id: adding.id, account_password: p }); setAdding(null); load() }} />
    </Dialog>
  )
  return (
    <Dialog title={manager ? 'Accès au coffre' : 'Historique du coffre'} onClose={onClose}>
      {error && <p role="alert" className="error">{error}</p>}
      {manager && !team && !error && <p className="muted small">Chargement…</p>}
      {team && (<>
        <ul className="vault-people">
          {team.people.map((p) => (
            <li key={p.id} className="row gap8">
              <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{p.name}</span>
              {p.is_manager ? <span className="muted small">Responsable</span>
                : p.member ? <button type="button" className="link-muted text-red" onClick={() => call({ action: 'remove_member', user_id: p.id }).then(load, (e) => setError(message(e)))}>Retirer l’accès</button>
                : <button type="button" className="link-accent" onClick={() => setAdding(p)}>Donner l’accès</button>}
            </li>
          ))}
        </ul>
      </>)}
      <History refresh={team} initialOpen={!manager} />
      <div className="confirm-actions"><button type="button" className="btn btn-bordered" onClick={onClose}>Fermer</button></div>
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
    <div className="stack6">
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="link-muted strong" style={{ alignSelf: "flex-start", textAlign: "left" }}>{open ? '▾' : '▸'} Historique</button>
      {open && error && <p role="alert" className="error">{error}</p>}
      {open && !events && !error && <p className="muted small">Chargement…</p>}
      {open && events && (events.length === 0 ? <p className="muted small">Aucune action pour le moment.</p> : (
        <ul className="vault-history muted small">
          {events.map((h) => <li key={h.id}>{new Date(h.created_at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })} · <b>{h.user_name}</b> {EVENT_LABELS[h.action] ?? h.action} {h.target}</li>)}
        </ul>
      ))}
    </div>
  )
}

const LockIcon = ({ size }: { size: number }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>

/** Page verrouillée : mot de passe du compte, ou Touch ID / Windows Hello si cet ordinateur est activé. */
function LockScreen({ devices }: { devices: string[] | null }) {
  const [available, setAvailable] = useState(false)
  const [saved, setSaved] = useState<Awaited<ReturnType<typeof savedTouchId>>>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let gone = false
    Promise.all([touchIdAvailable(), savedTouchId(devices)]).then(([a, s]) => { if (!gone) { setAvailable(a); setSaved(a ? s : null) } }, () => undefined)
    return () => { gone = true }
  }, [devices])
  async function touch() {
    if (!saved) return
    setBusy(true); setError(null)
    try { opened(await unlockWithTouchId(saved)) } catch (e) { setError(message(e)); setBusy(false) }
  }
  return (
    <div className="tt-card stack16 vault-lock">
      <div className="center stack6">
        <span className="vault-lock-icon"><LockIcon size={20} /></span>
        <h3>Page verrouillée</h3>
        <p className="muted small">Confirme que c’est bien toi. La page se reverrouille toute seule après 5 minutes sans activité.</p>
      </div>
      {saved && (<>
        <button type="button" className="btn btn-accent btn-block" disabled={busy} onClick={touch}>{busy ? 'Vérification…' : `Déverrouiller avec ${touchName}`}</button>
        {error && <p role="alert" className="error">{error}</p>}
        <p className="muted small center">ou avec ton mot de passe</p>
      </>)}
      <PasswordForm submitLabel="Déverrouiller" run={async (p) => opened(await call<Unlocked>({ action: 'unlock', account_password: p }))} />
      {available && devices && !saved && <p className="muted small">Pour utiliser {touchName} la prochaine fois, déverrouille puis clique sur « Activer {touchName} ».</p>}
    </div>
  )
}

/** Coffre des identifiants clients : le mot de passe n'est jamais chargé avec la liste. */
export default function VaultPage({ clients }: { clients: string[] }) {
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
  useEffect(() => { touchIdAvailable().then(setTouchOk) }, [])
  useEffect(() => { savedTouchId(data?.devices ?? []).then((s) => setTouchOn(!!s)) }, [data])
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
    <div className="page stack16">
      <div className="row gap12 wrap" style={{ alignItems: 'flex-end' }}>
        <div className="stack4" style={{ marginRight: 'auto' }}>
          <h1 className="row gap8 align-center">Identifiants
            {data?.access && !locked && <span className="vault-count" title={`${data.items.length} accès en tout`}>{q ? `${shownClients} / ${clientCount}` : clientCount} client{clientCount > 1 ? 's' : ''}</span>}
          </h1>
          <p className="muted small">Accès des clients : sites, réseaux sociaux et autres plateformes.{data?.access && !locked && data.items.length > 0 && ` ${data.items.length} accès en tout.`}</p>
        </div>
        {!locked && data?.access && (<>
          <button type="button" className="btn btn-bordered row gap8 align-center" title="Verrouiller maintenant" onClick={() => lockNow(call)}><LockIcon size={14} /> Verrouiller <span className="muted" style={{ fontVariantNumeric: 'tabular-nums' }}>{clock(left)}</span></button>
          <button type="button" className="btn btn-bordered" onClick={() => setTeam(true)}>{data.is_manager ? 'Accès' : 'Historique'}</button>
          <button type="button" className="btn btn-accent" onClick={() => setEdit(EMPTY)}>+ Nouvel identifiant</button>
        </>)}
      </div>
      {!locked && data?.access && (
        <div className="row gap12 align-center wrap">
          <div className="vault-search">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
            <input aria-label="Rechercher" placeholder="Rechercher un client, un site, Instagram…" value={q} onChange={(e) => setQ(e.target.value)} className="input" />
          </div>
          <span className="spacer" />
          {touchOk && !touchOn && <button type="button" className="link-accent small" onClick={() => setTouchSetup(true)}>Activer {touchName}</button>}
          {data.devices.length > 0 && <button type="button" className="link-muted" title="Retire Touch ID et Windows Hello de tous tes appareils ; le mot de passe sera redemandé" onClick={() => call({ action: 'remove_devices' }).then(load, (e) => setError(message(e)))}>Désactiver Touch ID / Windows Hello partout</button>}
        </div>
      )}
      {error && <p role="alert" className="error">{error}</p>}
      {!error && !locked && !data && <p className="muted small">Chargement…</p>}
      {status && !status.access && <p className="muted">Tu n’as pas accès au coffre. Demande au responsable du coffre de t’ajouter.</p>}
      {locked && status?.access !== false && <LockScreen devices={status?.devices ?? null} />}
      {!locked && data?.access && (
        <div className="tasks-table-wrap">
          <table className="tasks-table" style={{ minWidth: 900 }}>
            <thead><tr>{VAULT_COLS.map(([k, l]) => <SortTh key={k} label={l} k={k} sort={sort} onSort={changeSort} />)}<th /></tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={6} className="muted center" style={{ padding: 32 }}>{q ? 'Aucun résultat.' : 'Aucun identifiant pour le moment.'}</td></tr>}
              {rows.map((c, i) => {
                const first = i === 0 || !sameClient(rows[i - 1].client_name, c.client_name)
                const more = i < rows.length - 1 && sameClient(rows[i + 1].client_name, c.client_name) // même client juste après : pas de trait
                return (
                <tr key={c.id} className={more ? 'vault-more' : undefined}>
                  <td>{first && (<>
                    <div className="strong">{c.client_name}</div>
                    <button type="button" className="link-muted tiny-11" onClick={() => setEdit({ ...EMPTY, client_name: c.client_name, site_type: nextSiteType(data.items, c.client_name) })}>+ Ajouter un identifiant</button>
                  </>)}</td>
                  <td>{c.site_type ? <span className={`site-type site-${c.site_type}`}>{accessLabel(c)}</span> : <span className="muted">—</span>}</td>
                  <td className="vault-url">{c.login_url && <button type="button" className="link-accent" title={c.login_url} onClick={() => openUrl(c.login_url).catch((e) => setError(message(e)))}>{c.login_url.replace(/^https?:\/\//, '')}</button>}</td>
                  {KINDS.map((k) => (
                    <td key={k.key}>
                      {c[k.has] ? (<>
                        {c[k.user] && <div><button type="button" title="Copier l’identifiant" className="link-muted" onClick={() => navigator.clipboard.writeText(c[k.user]).then(() => setCopiedId(c.id + k.key)).catch(() => setError('Copie refusée.'))}>{c[k.user]}</button></div>}
                        <div style={{ whiteSpace: 'nowrap' }}><span className="muted" style={{ marginRight: 8 }}>••••••••</span><button type="button" className="link-accent" onClick={() => setReveal({ item: c, kind: k.key })}>Voir</button></div>
                        {copiedId === c.id + k.key && <span role="status" className="text-green strong tiny-11">✓ Copié dans le presse-papiers</span>}
                      </>) : <span className="muted">—</span>}
                    </td>
                  ))}
                  <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                    {confirmDel === c.id ? (<>
                      <span className="text-red small" style={{ marginRight: 8 }}>Supprimer définitivement ?</span>
                      <button type="button" className="link-muted text-red" style={{ marginRight: 8 }} onClick={() => { setConfirmDel(null); call({ action: 'delete', id: c.id }).then(load, (e) => setError(message(e))) }}>Oui</button>
                      <button type="button" className="link-muted" onClick={() => setConfirmDel(null)}>Non</button>
                    </>) : (<>
                      {c.has_client && <button type="button" aria-label={`Envoyer ses accès par e-mail à ${c.client_name}`} title="Envoyer les accès au client par e-mail" className="icon-btn vault-act" onClick={() => setReveal({ item: c, kind: 'client', mail: true })}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></svg></button>}
                      <button type="button" aria-label="Modifier" title="Modifier" className="icon-btn vault-act" onClick={() => setEdit({ id: c.id, client_name: c.client_name, site_type: c.site_type, platform: c.platform ?? '', login_url: c.login_url, username: c.username, password: '', admin_username: c.admin_username, admin_password: '' })}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /></svg></button>
                      <button type="button" aria-label="Supprimer" title="Supprimer" className="icon-btn vault-act vault-del" onClick={() => setConfirmDel(c.id)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6" /></svg></button>
                    </>)}
                  </td>
                </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {!locked && reveal && <RevealDialog item={reveal.item} kind={reveal.kind} mail={reveal.mail} devices={data?.devices ?? []} onClose={closeReveal} />}
      {!locked && touchSetup && <Dialog title={`Activer ${touchName} sur cet ordinateur`} onClose={() => setTouchSetup(false)}><p className="muted small">Ensuite, {touchName} remplacera ton mot de passe pour déverrouiller la page et voir un identifiant.</p><PasswordForm submitLabel="Activer" onClose={() => setTouchSetup(false)} run={async (p) => { await enableTouchId(p); setTouchSetup(false); load() }} /></Dialog>}
      {edit && <div hidden={locked}><EditDialog initial={edit} saved={data?.items.find((i) => i.id === edit.id)} clients={clients} items={data?.items ?? []} onClose={() => { if (!locked) setEdit(null) }} onSaved={() => { setEdit(null); load() }} /></div>}
      {!locked && team && <TeamDialog manager={!!data?.is_manager} onClose={() => setTeam(false)} />}
    </div>
  )
}
