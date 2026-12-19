'use client'
// Déco de fête : réglage d'équipe (admins) et choix personnel. Fichier identique sur le site et dans l'app (comme festive.css).
import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import './festive.css'

/* eslint-disable @typescript-eslint/no-explicit-any */
export const FESTIVE = [
  { key: 'noel', label: 'Noël', emoji: '🎄', detail: 'Bannière de boules suspendues avec ses petits personnages, et neige' },
  { key: 'nouvel_an', label: 'Nouvelle année', emoji: '🥂', detail: 'Bannière dorée avec l’année qui commence, feux d’artifice et confettis toutes les 3 minutes' },
  { key: 'paques', label: 'Pâques', emoji: '🐣', detail: 'Bannière d’œufs, de lapins et de cloches, pluie de pétales toutes les 3 minutes' },
  { key: 'galette', label: 'Galette des rois', emoji: '👑', detail: 'Bannière de couronnes, de galettes et de fèves, pluie de confettis dorés toutes les 3 minutes' },
  { key: 'ete', label: 'Été', emoji: '☀️', detail: 'Bannière de soleils, de glaces et de pastèques, pluie de confettis d’été toutes les 3 minutes' },
]
const CHANGED = 'shebapp-festive'
let seq = 0

const firstName = (full: string | null | undefined) => (full ?? '').trim().split(/\s+/)[0] || ''

/** Choix personnel : 'team' (comme l'équipe), 'none', ou un thème. */
async function myPref(client: any): Promise<{ uid: string | null; pref: string; name: string }> {
  const { data: { user } } = await client.auth.getUser()
  if (!user) return { uid: null, pref: 'team', name: '' }
  const { data, error } = await client.from('profiles').select('festive_pref, full_name').eq('id', user.id).maybeSingle()
  return { uid: user.id, pref: error ? 'team' : data?.festive_pref ?? 'team', name: error ? '' : firstName(data?.full_name) } // colonne absente : comme l'équipe
}

/** Thèmes de l'équipe (réglage admin) ; suit les changements en direct, et revérifie au retour sur la fenêtre. */
export function useTeamFestive(client: any): string[] {
  const [themes, setThemes] = useState<string[]>([])
  const load = useCallback(async () => {
    const { data, error } = await client.from('team_settings').select('festive').maybeSingle()
    if (!error) setThemes(data?.festive ?? []) // en cas d'erreur : on garde l'affichage actuel
  }, [client])
  useEffect(() => {
    const go = () => { load().catch(() => undefined) }
    go()
    const ch = client.channel(`festive-${++seq}`).on('postgres_changes', { event: '*', schema: 'public', table: 'team_settings' }, go).subscribe()
    window.addEventListener('focus', go); window.addEventListener(CHANGED, go)
    return () => { window.removeEventListener('focus', go); window.removeEventListener(CHANGED, go); client.removeChannel(ch) }
  }, [client, load])
  return themes
}

/** Choix personnel de l'utilisateur connecté. */
export function useMyFestive(client: any): { uid: string | null; pref: string; name: string } {
  const [me, setMe] = useState<{ uid: string | null; pref: string; name: string }>({ uid: null, pref: 'team', name: '' })
  useEffect(() => {
    const go = () => { myPref(client).then(setMe, () => undefined) }
    go()
    window.addEventListener('focus', go); window.addEventListener(CHANGED, go)
    return () => { window.removeEventListener('focus', go); window.removeEventListener(CHANGED, go) }
  }, [client])
  return me
}

/** Thèmes affichés pour moi : mon choix, sinon celui de l'équipe. */
export function useFestive(client: any): string[] {
  const team = useTeamFestive(client), { pref } = useMyFestive(client)
  return pref === 'team' ? team : pref === 'none' ? [] : [pref]
}

/** Anniversaire au format MM-JJ, à la date du jour (heure locale). */
export const birthdayKey = (d = new Date()) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Prénoms des collègues dont c'est l'anniversaire aujourd'hui. */
export function useBirthdays(client: any): string[] {
  const [names, setNames] = useState<string[]>([])
  const [day, setDay] = useState(birthdayKey)
  useEffect(() => { const t = setInterval(() => setDay(birthdayKey()), 60_000); return () => clearInterval(t) }, [])
  useEffect(() => {
    const go = () => {
      try {
        Promise.resolve(client.from('profiles').select('full_name').eq('birthday', day)).then((r: any) => {
          if (!r?.error) setNames((r?.data ?? []).map((p: any) => firstName(p.full_name)).filter(Boolean))
        }, () => undefined)
      } catch { /* client incomplet : pas d'anniversaire */ }
    }
    go()
    window.addEventListener('focus', go); window.addEventListener(CHANGED, go)
    return () => { window.removeEventListener('focus', go); window.removeEventListener(CHANGED, go) }
  }, [client, day])
  return names
}

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre']

/** Ma date d'anniversaire (jour et mois, sans l'année). */
function BirthdayField({ client, uid }: { client: any; uid: string | null }) {
  const [value, setValue] = useState<string | null>(null)
  const [state, setState] = useState<'' | 'saving' | 'saved' | 'error'>('')
  useEffect(() => {
    if (!uid) return
    Promise.resolve(client.from('profiles').select('birthday').eq('id', uid).maybeSingle()).then((r: any) => { if (!r?.error) setValue(r?.data?.birthday ?? '') }, () => undefined)
  }, [client, uid])
  const [m, d] = (value ?? '').split('-')
  async function save(next: string) {
    setValue(next)
    const [mm, dd] = next.split('-')
    if (next && (!mm || !dd)) return // attend le jour et le mois
    setState('saving')
    const r = await client.from('profiles').update({ birthday: next || null }).eq('id', uid)
    setState(r.error ? 'error' : 'saved')
    window.dispatchEvent(new Event(CHANGED))
  }
  const days = m ? new Date(2024, Number(m), 0).getDate() : 31
  return (
    <div className="festive-birthday">
      <select aria-label="Jour" value={d ?? ''} disabled={!uid || value === null} onChange={(e) => save(e.target.value ? `${m ?? ''}-${e.target.value}` : '')}>
        <option value="">Jour</option>
        {Array.from({ length: days }, (_, i) => String(i + 1).padStart(2, '0')).map((x) => <option key={x} value={x}>{Number(x)}</option>)}
      </select>
      <select aria-label="Mois" value={m ?? ''} disabled={!uid || value === null} onChange={(e) => save(e.target.value ? `${e.target.value}-${d ?? ''}` : '')}>
        <option value="">Mois</option>
        {MONTHS.map((x, i) => <option key={x} value={String(i + 1).padStart(2, '0')}>{x}</option>)}
      </select>
      {value && <button type="button" onClick={() => save('')}>Effacer</button>}
      {state === 'saved' && <small>Enregistré</small>}
      {state === 'error' && <small className="festive-error">Non enregistré</small>}
    </div>
  )
}

/** Année fêtée : celle qui arrive en novembre et décembre, sinon l'année en cours. */
export const festiveYear = (d = new Date()) => d.getFullYear() + (d.getMonth() >= 10 ? 1 : 0)

/** Paramètres : ma déco (chacun) + la déco de l'équipe (admins, un seul thème à la fois). */
export function FestiveChoices({ client }: { client: any }) {
  const themes = useTeamFestive(client)
  const me = useMyFestive(client)
  const [admin, setAdmin] = useState<boolean | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [mine, setMine] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { client.rpc('is_admin').then((r: any) => setAdmin(r.data === true), () => setAdmin(false)) }, [client])
  async function toggle(key: string, on: boolean) {
    setBusy(key); setError(null)
    const r = await client.rpc('set_festive', { p_theme: key, p_on: on })
    if (r.error) setError(r.error.message)
    window.dispatchEvent(new Event(CHANGED))
    setBusy(null)
  }
  async function choose(pref: string) {
    if (!me.uid) return
    setMine(pref); setError(null)
    const r = await client.from('profiles').update({ festive_pref: pref }).eq('id', me.uid)
    if (r.error) setError('Choix non enregistré : ' + r.error.message)
    window.dispatchEvent(new Event(CHANGED))
    setMine(null)
  }
  const teamLabel = FESTIVE.find((f) => themes.includes(f.key))?.label ?? 'aucune'
  const current = mine ?? me.pref
  return (
    <div className="festive-choices">
      <b>Mon anniversaire</b>
      <BirthdayField client={client} uid={me.uid} />
      <small>Le jour J, toute l’équipe voit un bandeau et des confettis à ton nom. Seuls le jour et le mois sont gardés.</small>
      <b className="festive-team">Ma déco</b>
      <div className="festive-pills" role="radiogroup" aria-label="Ma déco">
        {[{ key: 'team', label: `Comme l’équipe (${teamLabel})`, emoji: '👥' }, { key: 'none', label: 'Aucune', emoji: '🚫' }, ...FESTIVE].map((f) => (
          <button key={f.key} type="button" role="radio" aria-checked={current === f.key} disabled={!me.uid || mine !== null} onClick={() => choose(f.key)}>
            <span aria-hidden="true">{f.emoji}</span> {f.label}
          </button>
        ))}
      </div>
      <small>Ne change que pour toi.</small>
      <b className="festive-team">Déco de l’équipe</b>
      {FESTIVE.map((f) => (
        <label key={f.key}>
          <input type="checkbox" disabled={!admin || busy !== null} checked={busy ? busy === f.key && !themes.includes(f.key) : themes.includes(f.key)} onChange={(e) => toggle(f.key, e.target.checked)} />
          <span className="festive-emoji" aria-hidden="true">{f.emoji}</span>
          <span><b>{f.label}</b><small>{f.detail}</small></span>
        </label>
      ))}
      {admin === false && <small>Seuls les admins peuvent changer la déco de l’équipe.</small>}
      {error && <small role="alert" className="festive-error">{error}</small>}
    </div>
  )
}

// Hasard fixe : le même à chaque affichage
const rnd = (i: number, k: number) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return Math.round((x - Math.floor(x)) * 100) / 100 }
const vars = (o: Record<string, string>) => o as CSSProperties
const SHEBAM = '#FCCD00' // jaune de la marque
const GOLD = [SHEBAM, '#fde27a', '#d9a90a', '#f8e7b0', '#d1d5db']
const PASTEL = ['#f9a8d4', '#a5b4fc', '#86efac', '#fde047', '#fdba74']
const PARTY = ['#ec4899', '#3b82f6', SHEBAM, '#22c55e', '#a855f7']
const SUMMER = ['#f06a3c', '#1fb5bf', SHEBAM, '#ef4d5a', '#7dd87d']

function Falling({ count, kind, colors = GOLD }: { count: number; kind: 'flake' | 'petal' | 'confetti'; colors?: string[] }) {
  return <>{Array.from({ length: count }, (_, i) => {
    const size = kind === 'flake' ? 4 + rnd(i, 1) * 8 : 8 + rnd(i, 1) * 7
    const snow = kind === 'flake' // continue ; confettis et pétales ne tombent qu'une fois par passage
    const time = snow ? 11 + rnd(i, 2) * 13 : 7 + rnd(i, 2) * 4
    return <i key={i} className={`festive-${kind}`} style={vars({
      left: `${rnd(i, 3) * 100}%`, width: `${size}px`, height: `${size}px`, '--fall': `${time}s`, '--late': `${snow ? -rnd(i, 4) * time : rnd(i, 4) * 6}s`,
      '--drift': `${-50 + rnd(i, 5) * 100}px`, '--seen': `${0.45 + rnd(i, 6) * 0.45}`, ...(kind === 'petal' ? { background: PASTEL[i % 3] } : kind === 'confetti' ? { background: colors[i % 5], height: `${size / 2}px` } : {}),
    })} />
  })}</>
}

/** Feux d'artifice : `spots` points de départ, jamais tous en même temps. */
function Fireworks() {
  return <>{[[30, 24, 0], [72, 18, 2.3], [52, 34, 4.6], [88, 40, 6.4], [16, 46, 8]].map(([x, y, late], k) => (
    <span key={k} className="festive-burst" style={vars({ left: `${x}%`, top: `${y}%`, '--late': `${late}s` })}>
      {Array.from({ length: 28 }, (_, i) => <i key={i} style={vars({ background: i % 2 ? GOLD[k % 3] : ['#ec4899', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7'][k], '--turn': `${i * (360 / 14)}deg`, '--reach': `${i < 14 ? -92 : -54}px` })} />)}
    </span>
  ))}</>
}

const EVERY = 180_000, SHOW = 18_000
/** Vrai pendant 18 s à l'arrivée du thème, puis toutes les 3 minutes. */
function useShow() {
  const [on, setOn] = useState(true)
  useEffect(() => {
    let end = setTimeout(() => setOn(false), SHOW)
    const again = setInterval(() => { setOn(true); clearTimeout(end); end = setTimeout(() => setOn(false), SHOW) }, EVERY)
    return () => { clearTimeout(end); clearInterval(again) }
  }, [])
  return on
}
function Show({ theme }: { theme: string }) {
  if (!useShow()) return null
  if (theme === 'nouvel_an') return <><Falling kind="confetti" count={44} /><Fireworks /></>
  if (theme === 'anniv') return <Falling kind="confetti" count={50} colors={PARTY} />
  if (theme === 'galette') return <Falling kind="confetti" count={44} />
  if (theme === 'ete') return <Falling kind="confetti" count={44} colors={SUMMER} />
  return <Falling kind="petal" count={40} />
}

/** À poser une seule fois, à côté du contenu : ne capte jamais les clics. */
export function Festive({ client }: { client: any }) {
  const on = useFestive(client)
  const birthdays = useBirthdays(client)
  const theme = birthdays.length ? 'anniv' : FESTIVE.find((f) => on.includes(f.key))?.key
  if (!theme) return null
  return (
    <div className="festive" aria-hidden="true">
      {theme === 'noel' ? <Falling kind="flake" count={30} /> : <Show key={theme} theme={theme} />}
    </div>
  )
}

// ── Bannières ────────────────────────────────────────────────────────────────
type Kind = 'ball' | 'drop' | 'onion' | 'bell' | 'heart' | 'star' | 'flake' | 'tree' | 'glass' | 'clock' | 'egg' | 'flower' | 'carrot' | 'chick' | 'bunny' | 'galette' | 'crown' | 'feve' | 'sun' | 'icecream' | 'palm' | 'watermelon' | 'shell' | 'glasses' | 'balloon' | 'gift' | 'cake'
const WHITE = '#fdf3ef', STAR = 'm0-10 2.900 6.400 7 .8-5.200 4.700 1.400 6.900L0 5.300-6.100 8.800-4.700 1.900-9.900-2.800l7-.8Z'

/** Galette : pâte dorée en losanges, une part coupée (frangipane) et une couronne posée dessus. */
const HATCH = [-10, -5, 0, 5, 10].flatMap((d) => { const h = Math.sqrt(15 * 15 - d * d); return [[-45, d, h], [45, d, h]] }) as [number, number, number][]
function Galette() {
  return <>
    <circle r="19" fill="#e2a23e" /><circle r="16" fill="#f2c15a" />
    {HATCH.map(([a, d, h], i) => <path key={i} d={`M${d} ${-h}V${h}`} transform={`rotate(${a})`} stroke="#c9862a" strokeWidth="1" opacity=".75" />)}
    <path d="M0 0V-19A19 19 0 0 1 16.450-9.500Z" fill="#f6e3a8" stroke="#c9862a" strokeWidth="1" strokeLinejoin="round" />
    <path d="M-11-17v-9l3.500 3 3.500-6 3.500 6 3.500-3v9Z" fill={SHEBAM} stroke="#b88a00" strokeWidth=".8" />
  </>
}

/** Décoration dessinée autour de (0, 0), accrochée par le haut. */
function Shape({ kind, fill, line }: { kind: Kind; fill: string; line: string }) {
  const pen = { fill: 'none', stroke: line, strokeWidth: 1.2 }
  switch (kind) {
    case 'ball': return <><rect x="-3" y="-25" width="6" height="5" rx="1" fill={fill} /><circle r="21" fill={fill} /><path d="M-20-5H20M-20 6H20M-20 .5l5-5 5 10 5-10 5 10 5-10 5 10 5-10 5 5" {...pen} /></>
    case 'drop': return <><path d="M0-34C3-22 20-16 20 0S5 22 2 28h-4C-5 22-20 16-20 0S-3-22 0-34Z" fill={fill} /><path d="M0 30c5 6 4 10 0 16-4-6-5-10 0-16Z" fill={fill} /><circle r="11" {...pen} /><path d={STAR} transform="scale(.75)" {...pen} /></>
    case 'onion': return <><path d="M0-19C4-9 22-8 24 0 22 8 4 9 0 19-4 9-22 8-24 0-22-8-4-9 0-19Z" fill={fill} /><path d="M0-8V8M-7-4 7 4M-7 4 7-4" {...pen} strokeWidth="1.800" strokeLinecap="round" /></>
    case 'bell': return <><path d="M-4-32h8v5c9 2 13 10 13 20 0 12 2 19 7 25h-48c5-6 7-13 7-25 0-10 4-18 13-20Z" fill={fill} /><circle cy="23" r="4" fill={fill} /><path d="M-18 3h36M-19 10h38M-18 10l4.500-7 4.500 7 4.500-7L0 10l4.500-7L9 10l4.500-7 4.500 7" {...pen} /></>
    case 'heart': return <path d="M0 13C-20 0-14-13-6-12-2-12 0-8 0-6c0-2 2-6 6-6C14-13 20 0 0 13Z" fill={fill} />
    case 'star': return <path d={STAR} fill={fill} />
    case 'flake': return <g stroke={fill} strokeWidth="2.600" strokeLinecap="round" fill="none">{[0, 60, 120, 180, 240, 300].map((a) => <path key={a} d="M0 0v-13M-4-11 0-7l4-4" transform={`rotate(${a})`} />)}</g>
    case 'tree': return <path d="m0-19 11 15H6l9 12H3v7h-6V8h-12l9-12h-5Z" fill={fill} />
    case 'glass': return <><path d="M-9-28H9C12-8 8 4 0 5-8 4-12-8-9-28Z" fill={WHITE} opacity=".3" /><path d="M-10-16h20C10-4 7 4 0 5-7 4-10-4-10-16Z" fill={fill} /><path d="M0 5v18M-8 24H8" stroke={fill} strokeWidth="2.600" strokeLinecap="round" /><path d="M-9-28H9C12-8 8 4 0 5-8 4-12-8-9-28Z" {...pen} />{[[-3, -9], [3, -5], [1, -12]].map(([x, y], i) => <circle key={i} className="festive-bubble" cx={x} cy={y} r="1.300" fill="#fff" style={vars({ '--late': `${-i * 0.6}s` })} />)}</>
    case 'clock': return <><rect x="-3" y="-23" width="6" height="5" rx="1" fill={fill} /><circle r="19" fill={fill} /><circle r="14.500" {...pen} /><path d="M0 0V-11M0 0-4.500-8" {...pen} strokeWidth="2" strokeLinecap="round" /><path d="M0-14v2.500M0 14v-2.500M14 0h-2.500M-14 0h2.500" {...pen} /></>
    case 'egg': return <><path d="M0-25C11-25 18-6 18 5A18 18 0 0 1-18 5C-18-6-11-25 0-25Z" fill={fill} /><path d="M-15-8H15M-18 8H18M-18 0l4.500-5 4.500 7 4.500-7L0 2l4.500-7L9 2l4.500-7L18 0" {...pen} />{[-9, 0, 9].map((x) => <circle key={x} cx={x} cy="14" r="1.800" fill={line} />)}</>
    case 'flower': return <>{[0, 72, 144, 216, 288].map((a) => <ellipse key={a} cy="-9" rx="6" ry="8" fill={fill} transform={`rotate(${a})`} />)}<circle r="5" fill={fill === SHEBAM ? WHITE : SHEBAM} /></>
    case 'carrot': return <><path d="M0-9C-2-20-9-18-8-20M0-9C0-22 0-20 0-22M0-9C2-20 9-18 8-20" stroke="#5fc79d" strokeWidth="3.600" fill="none" strokeLinecap="round" /><path d="M-8-8Q0-13 8-8 8 8 0 21-8 8-8-8Z" fill="#ff9d5c" /><path d="M-7-2h6M1 4h5M-4 10h4" stroke="#d96f2c" strokeWidth="1.400" strokeLinecap="round" /></>
    case 'chick': return <><circle cy="3" r="13" fill={SHEBAM} /><path d="M-1-9c-4-5 1-7 1-3 1-4 5-2 1 3" fill={SHEBAM} /><circle cx="-4.500" r="1.500" fill="#3a2a63" /><circle cx="4.500" r="1.500" fill="#3a2a63" /><path d="m-3 3 3 4 3-4Z" fill="#f2803a" /><path d="M-13 3q-4 4 0 8M13 3q4 4 0 8" stroke={SHEBAM} strokeWidth="3" fill="none" strokeLinecap="round" /></>
    case 'galette': return <Galette />
    case 'crown': return <><path d="M-17 11V-7l8.500 7L0-14l8.500 14L17-7v18Z" fill={fill} /><path d="M-17 6h34" {...pen} />{[-17, 0, 17].map((x, i) => <circle key={x} cx={x} cy={i === 1 ? -14 : -7} r="2.400" fill={line} />)}</>
    case 'feve': return <><ellipse rx="9" ry="13" fill={fill} /><path d="M-2-7q6 7 0 14" {...pen} strokeWidth="1.800" strokeLinecap="round" /></>
    case 'sun': return <><g stroke={fill} strokeWidth="2.600" strokeLinecap="round">{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <path key={a} d="M0-15v-5" transform={`rotate(${a})`} />)}</g><circle r="11" fill={fill} /><path d="M-4 2q4 4 8 0" {...pen} strokeWidth="1.600" strokeLinecap="round" /><circle cx="-4" cy="-3" r="1.300" fill={line} /><circle cx="4" cy="-3" r="1.300" fill={line} /></>
    case 'icecream': return <><path d="M-9 2 0 26 9 2Z" fill="#e3ad62" /><path d="M-6 8l9 6M-3 16l5-4" stroke="#b9823a" strokeWidth="1.200" /><circle cy="-2" r="10" fill={fill} /><circle cy="-15" r="8" fill={SHEBAM === fill ? '#ffb3d1' : SHEBAM} /></>
    case 'palm': return <><path d="M0-6q4 16-1 30" stroke="#a8743f" strokeWidth="4" fill="none" strokeLinecap="round" />{[-70, -30, 10, 50, 90].map((a) => <ellipse key={a} cx="10" cy="-6" rx="11" ry="4" fill={fill} transform={`rotate(${a - 20} 0 -6)`} />)}<circle cx="-2" cy="-2" r="3" fill="#8a5a2b" /><circle cx="3" cy="-1" r="3" fill="#8a5a2b" /></>
    case 'watermelon': return <><path d="M-21-6a21 21 0 0 0 42 0Z" fill="#2f9e5b" /><path d="M-18-6a18 18 0 0 0 36 0Z" fill="#ef4d5a" />{[[-8, 0], [0, 4], [8, 0], [-3, 9], [4, 10]].map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx="1.200" ry="2" fill="#3a1a1a" />)}</>
    case 'glasses': return <><path d="M-2-14C0-18 0-18 2-14" stroke={line} strokeWidth="1.600" fill="none" /><path d="M-22-6h44" stroke="#3a2a1a" strokeWidth="2" strokeLinecap="round" /><path d="M-21-6h17c0 9-3 13-9 13s-8-4-8-13ZM4-6h17c0 9-2 13-8 13s-9-4-9-13Z" fill="#2b2f3a" /><path d="M-17-3l4 0M8-3l4 0" stroke="#fff" strokeWidth="1.600" strokeLinecap="round" opacity=".7" /></>
    case 'balloon': return <><path d="M0-26C13-26 17-14 17-6 17 6 8 13 0 15-8 13-17 6-17-6-17-14-13-26 0-26Z" fill={fill} /><path d="M-2 15h4l-2 3Z" fill={fill} /><path d="M0 18q-4 6 0 12t0 12" stroke="#fff" strokeWidth="1" fill="none" opacity=".7" /><ellipse cx="-7" cy="-14" rx="3" ry="6" fill="#fff" opacity=".35" transform="rotate(25 -7 -14)" /></>
    case 'gift': return <><rect x="-15" y="-8" width="30" height="24" rx="2" fill={fill} /><rect x="-17" y="-14" width="34" height="8" rx="2" fill={fill} /><path d="M-3-14h6v30h-6Z" fill={SHEBAM === fill ? '#ec4899' : SHEBAM} /><path d="M0-14C-6-24-14-20-8-14M0-14C6-24 14-20 8-14" stroke={SHEBAM === fill ? '#ec4899' : SHEBAM} strokeWidth="2.600" fill="none" /></>
    case 'cake': return <><rect x="-18" y="0" width="36" height="16" rx="3" fill={fill} /><path d="M-18 4q4.500 5 9 0t9 0 9 0 9 0" stroke="#fff" strokeWidth="2.400" fill="none" strokeLinecap="round" /><rect x="-12" y="-10" width="24" height="11" rx="2" fill="#fff" opacity=".92" />{[-6, 0, 6].map((x) => <g key={x}><rect x={x - 1.200} y="-18" width="2.400" height="8" fill={SHEBAM} /><path d={`M${x}-23q2.500 3 0 5-2.500-2 0-5Z`} fill="#ff9d5c" /></g>)}</>
    case 'shell': return <><path d="M0 13-17-3C-13-14 13-14 17-3Z" fill={fill} /><path d="M0 13-10-10M0 13-4-12M0 13 4-12M0 13 10-10" {...pen} /></>
    case 'bunny': return <><ellipse cx="-6" cy="-19" rx="4.500" ry="12" fill={fill} transform="rotate(-8 -6 -19)" /><ellipse cx="6" cy="-19" rx="4.500" ry="12" fill={fill} transform="rotate(8 6 -19)" /><path d="M-6-25v10M6-25v10" stroke={line} strokeWidth="2.400" strokeLinecap="round" opacity=".7" /><circle r="13" fill={fill} /><circle cx="-5" cy="-1" r="1.600" fill="#3a2a63" /><circle cx="5" cy="-1" r="1.600" fill="#3a2a63" /><path d="M-2 4h4L0 6.500ZM0 6.500V9" fill={line} stroke={line} strokeWidth="1" /></>
  }
}

/** Petits personnages : assis, qui grimpe au fil, ou suspendu. (0, 0) = là où ils s'appuient. */
const HATS: Record<string, ReactNode> = {
  noel: <><path d="M-4-.800C-4-6 4-6 4-.800Z" fill="#c2512a" /><path d="M-4.200-.800h8.400" stroke={WHITE} strokeWidth="1.600" /><circle cy="-5.300" r="1.500" fill={WHITE} /></>,
  paques: <><ellipse cx="-2" cy="-7" rx="1.500" ry="4" fill={WHITE} /><ellipse cx="2" cy="-7" rx="1.500" ry="4" fill={WHITE} /><path d="M-3.700-1C-3.700-5 3.700-5 3.700-1Z" fill={WHITE} /></>,
  nouvel_an: <><path d="M-3.500-1.500 0-11 3.500-1.500Z" fill="#e86fa5" /><circle cy="-11" r="1.500" fill="#f8dc8c" /></>,
  galette: <path d="M-4-1.500V-8l2 2.200L0-9.500l2 3.700L4-8v6.500Z" fill={SHEBAM} />,
  ete: <><path d="M-3.200-2.400C-3.200-6.800 3.200-6.800 3.200-2.400Z" fill="#e9c46a" /><ellipse cy="-2.400" rx="6.500" ry="1.600" fill="#e9c46a" /><path d="M-3.200-3.300h6.400" stroke="#f06a3c" strokeWidth="1.100" /></>,
}

function Person({ pose, coat, hat }: { pose: 'sit' | 'climb' | 'hang'; coat: string; hat: string }) {
  const skin = '#f3b58d', limb = { fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  const head = (x: number, y: number) => <g transform={`translate(${x} ${y})`}><circle r="3.600" fill={skin} />{HATS[hat] ?? HATS.nouvel_an}</g>
  if (pose === 'sit') return <g className="festive-wave">
    <path d="M1-1 8 0l1 9" stroke={WHITE} strokeWidth="3.600" {...limb} /><path d="M-1-1 5 2l-1 9" stroke="#d8c6c2" strokeWidth="3.600" {...limb} /><path d="M-4 1c-1-7 0-12 4-12s5 5 4 12Z" fill={coat} />
    <path d="M-2-8-7-2" stroke={coat} strokeWidth="3" {...limb} /><path className="festive-arm" d="M2-9 8-15" stroke={coat} strokeWidth="3" {...limb} />{head(0, -15)}
  </g>
  if (pose === 'climb') return <g>
    <path d="M-2 8 3 13l-3 7M0 8l5 3-2 8" stroke={WHITE} strokeWidth="3.400" {...limb} /><path d="M-6-2c2-4 7-3 7 1l1 10h-7Z" fill={coat} /><path d="M-3-1 1-9M-1 1l3-4" stroke={coat} strokeWidth="2.800" {...limb} />{head(-4, -7)}
  </g>
  return <g>
    <path d="M-3 0-2 9M3 0 2 9" stroke={coat} strokeWidth="2.800" {...limb} /><path d="M-4 9h8l1 12h-9Z" fill={coat} /><path d="M-2 21-5 31M2 21l5 8" stroke={WHITE} strokeWidth="3.400" {...limb} />{head(0, 8)}
  </g>
}

type Hung = [x: number, y: number, kind: Kind, color: 'a' | 'b' | 'white' | 'shebam', scale: number, person?: 'sit' | 'climb' | 'hang']
// Mesuré depuis le titre vers le bord de l'écran
const LEFT: Hung[] = [
  [26, 70, 'onion', 'shebam', 0.8], [76, 78, 'bell', 'b', 1, 'climb'], [128, 46, 'heart', 'a', 0.9], [166, 88, 'drop', 'white', 0.9], [214, 50, 'ball', 'shebam', 0.6], [252, 96, 'tree', 'white', 1],
  [300, 74, 'ball', 'b', 1, 'sit'], [346, 40, 'star', 'shebam', 1], [388, 72, 'drop', 'a', 0.85], [434, 52, 'flake', 'b', 1], [476, 92, 'ball', 'white', 0.75], [524, 56, 'bell', 'shebam', 0.75], [572, 84, 'onion', 'b', 0.9],
  [618, 44, 'heart', 'white', 0.8], [662, 80, 'ball', 'a', 0.9, 'hang'], [712, 50, 'star', 'shebam', 1], [756, 84, 'drop', 'white', 0.8],
]
const RIGHT: Hung[] = [
  [28, 56, 'flake', 'b', 1], [78, 84, 'ball', 'white', 1, 'sit'], [128, 48, 'onion', 'shebam', 0.8], [172, 92, 'tree', 'a', 1], [214, 44, 'heart', 'white', 0.8], [258, 76, 'bell', 'shebam', 0.9], [308, 54, 'star', 'shebam', 1],
  [350, 72, 'ball', 'b', 0.9, 'hang'], [400, 42, 'ball', 'white', 0.5], [442, 86, 'drop', 'a', 0.9], [490, 52, 'heart', 'a', 0.9], [534, 84, 'bell', 'white', 0.8, 'climb'], [584, 48, 'flake', 'b', 0.9], [628, 88, 'onion', 'shebam', 0.9],
  [676, 56, 'ball', 'b', 0.7], [722, 92, 'tree', 'white', 1], [764, 50, 'star', 'shebam', 0.9],
]

type Look = { title: [string, () => string]; a: [string, string]; b: [string, string]; line: string; coats: [string, string]; swap: Partial<Record<Kind, Kind>>; nobody?: true }
/** Même composition pour les trois fêtes : couleurs, titre et décorations changent. */
const LOOKS: Record<string, Look> = {
  noel: { title: ['JOYEUX', () => 'Noël'], a: ['#f2955a', '#8f3a1c'], b: ['#4bab88', '#2a705b'], line: '#3a9375', coats: ['#3a9375', '#d2693a'], swap: {} },
  nouvel_an: { title: ['BONNE ANNÉE', () => String(festiveYear())], a: ['#fde27a', '#e0a800'], b: ['#b9c4ec', '#5f6cab'], line: '#c99700', coats: ['#5f6cab', SHEBAM], swap: { bell: 'glass', heart: 'star', tree: 'clock' } },
  galette: { title: ['BONNE', () => 'Galette'], a: ['#f6d58a', '#c98a2c'], b: ['#f0b9c8', '#9b2c4b'], line: '#c98a2c', coats: ['#9b2c4b', '#c98a2c'], swap: { ball: 'galette', drop: 'crown', onion: 'feve', bell: 'crown', heart: 'feve', tree: 'galette', flake: 'star' } },
  ete: { title: ['BEL', () => 'Été'], a: ['#ffb38a', '#f06a3c'], b: ['#9be3e0', '#1f9aa5'], line: '#1f9aa5', coats: ['#1f9aa5', '#f06a3c'], swap: { ball: 'sun', drop: 'icecream', onion: 'watermelon', bell: 'glasses', heart: 'shell', tree: 'icecream', flake: 'shell', star: 'sun' }, nobody: true },
  anniv: { title: ['JOYEUX ANNIVERSAIRE', () => ''], a: ['#ff9ccc', '#ec4899'], b: ['#9ec5ff', '#3b82f6'], line: '#ec4899', coats: ['#3b82f6', '#ec4899'], swap: { ball: 'balloon', drop: 'balloon', onion: 'gift', bell: 'cake', heart: 'balloon', tree: 'gift', flake: 'star' } },
  paques: { title: ['JOYEUSES', () => 'Pâques'], a: ['#ffb3d1', '#e86fa5'], b: ['#a8efcf', '#4fbf96'], line: '#e86fa5', coats: ['#4fbf96', '#e86fa5'], swap: { ball: 'egg', drop: 'egg', onion: 'flower', heart: 'flower', tree: 'carrot', star: 'chick', flake: 'bunny' } },
}
const HEIGHT: Record<Kind, number> = { ball: 25, drop: 34, onion: 19, bell: 32, heart: 7, star: 10, flake: 13, tree: 19, glass: 28, clock: 23, egg: 25, flower: 15, carrot: 21, chick: 14, bunny: 30, galette: 26, crown: 14, feve: 13, sun: 20, icecream: 23, palm: 14, watermelon: 6, shell: 11, glasses: 14, balloon: 26, gift: 22, cake: 23 }

function Ornaments({ side, theme }: { side: 'left' | 'right'; theme: string }) {
  const look = LOOKS[theme]
  const paint = (c: string) => c === 'white' ? WHITE : c === 'shebam' ? SHEBAM : `url(#festive-${c}-${side})`
  const drawing = <svg width="790" height="150" viewBox="0 0 790 150">
    <defs>
      {(['a', 'b'] as const).map((k) => <linearGradient key={k} id={`festive-${k}-${side}`}><stop stopColor={look[k][0]} /><stop offset="1" stopColor={look[k][1]} /></linearGradient>)}
    </defs>
    {Array.from({ length: 34 }, (_, i) => <path key={i} className="festive-bulb" d="M0-4 1-1 4 0 1 1 0 4-1 1-4 0-1-1Z" fill={['#fff', SHEBAM, look.a[0], look.b[0]][i % 4]} transform={`translate(${Math.round(rnd(i, 7) * 780)} ${Math.round(12 + rnd(i, 8) * 126)}) scale(${0.5 + rnd(i, 9) * 0.6})`} style={vars({ '--late': `${-rnd(i, 4) * 2.5}s` })} />)}
    {(side === 'left' ? LEFT : RIGHT).map(([away, y, shape, color, scale, person], i) => {
      const kind = look.swap[shape] ?? shape
      const x = side === 'left' ? 790 - away : away
      const top = y - scale * HEIGHT[kind]
      const coat = look.coats[color === 'b' ? 1 : 0]
      return <g key={i} className="festive-swing" style={vars({ transformOrigin: `${x}px 0px`, '--late': `${-rnd(i, 2) * 6}s`, '--swing': `${person ? 2 : 3.500}deg` })}>
        <path d={`M${x} 0V${top}`} stroke="#fff" strokeWidth="1.500" strokeDasharray="0 5" strokeLinecap="round" opacity=".75" />
        <g transform={`translate(${x} ${y}) scale(${scale})`}><Shape kind={kind} fill={paint(color)} line={color === 'white' ? look.line : color === 'shebam' ? '#3b2f00' : WHITE} /></g>
        {person && !look.nobody && <g transform={`translate(${person === 'sit' ? x + 8 : x} ${person === 'sit' ? y - scale * 19 : person === 'climb' ? top - 20 : y + scale * 20})`}><Person pose={person} coat={coat} hat={theme} /></g>}
      </g>
    })}
  </svg>
  return <div className={`festive-side festive-${side}`}>{drawing}{drawing}</div> // la copie ne sert qu'aux très grands écrans
}

/** Bannière de fête, à poser en haut du contenu : elle défile avec la page et ne recouvre rien. */
export function FestiveBanner({ client }: { client: any }) {
  const on = useFestive(client)
  const [, tick] = useState(0) // l'année suit le calendrier même si l'app reste ouverte au Nouvel An
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 60_000); return () => clearInterval(t) }, [])
  const birthdays = useBirthdays(client)
  const me = useMyFestive(client)
  const theme = birthdays.length ? 'anniv' : FESTIVE.find((f) => on.includes(f.key))?.key
  if (!theme) return null
  const forMe = me.pref !== 'team' && me.pref !== 'none' && me.name // déco choisie pour soi : à son nom
  const [over, main] = LOOKS[theme].title
  const who = birthdays.length > 1 ? `${birthdays.slice(0, -1).join(', ')} & ${birthdays[birthdays.length - 1]}` : birthdays[0]
  return (
    <div key={theme} className={`festive-banner festive-${theme}`} aria-hidden="true" data-still="">
      <Ornaments side="left" theme={theme} />
      <div className="festive-title"><small>{over}</small><b>{theme === 'anniv' ? who : main()}</b><small>{theme === 'anniv' ? 'DE LA PART DE TOUTE L’ÉQUIPE' : forMe ? `À ${me.name.toLocaleUpperCase('fr')}` : 'À TOUTE L’ÉQUIPE'}</small></div>
      <Ornaments side="right" theme={theme} />
    </div>
  )
}
