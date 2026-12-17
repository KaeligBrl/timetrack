'use client'
// Déco de fête, commune à toute l'équipe. Fichier identique sur le site et dans l'app (comme festive.css).
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import './festive.css'

/* eslint-disable @typescript-eslint/no-explicit-any */
export const FESTIVE = [
  { key: 'noel', label: 'Noël', emoji: '🎄', detail: 'Bannière de boules suspendues avec ses petits personnages, et neige' },
  { key: 'nouvel_an', label: 'Nouvelle année', emoji: '🥂', detail: 'Feux d’artifice, confettis dorés et l’année qui commence' },
  { key: 'paques', label: 'Pâques', emoji: '🐣', detail: 'Guirlande d’œufs, pétales et passage du lapin' },
]
const CHANGED = 'shebapp-festive'
let seq = 0

/** Thèmes cochés ; suit les changements en direct, et revérifie au retour sur la fenêtre. */
export function useFestive(client: any): string[] {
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

/** Année fêtée : celle qui arrive en novembre et décembre, sinon l'année en cours. */
export const festiveYear = (d = new Date()) => d.getFullYear() + (d.getMonth() >= 10 ? 1 : 0)

/** Cases à cocher des Paramètres : un seul thème à la fois. */
export function FestiveChoices({ client }: { client: any }) {
  const themes = useFestive(client)
  const [admin, setAdmin] = useState<boolean | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => { client.rpc('is_admin').then((r: any) => setAdmin(r.data === true), () => setAdmin(false)) }, [client])
  async function toggle(key: string, on: boolean) {
    setBusy(key); setError(null)
    const r = await client.rpc('set_festive', { p_theme: key, p_on: on })
    if (r.error) setError(r.error.message)
    window.dispatchEvent(new Event(CHANGED))
    setBusy(null)
  }
  return (
    <div className="festive-choices">
      {FESTIVE.map((f) => (
        <label key={f.key}>
          <input type="checkbox" disabled={!admin || busy !== null} checked={busy ? busy === f.key && !themes.includes(f.key) : themes.includes(f.key)} onChange={(e) => toggle(f.key, e.target.checked)} />
          <span className="festive-emoji" aria-hidden="true">{f.emoji}</span>
          <span><b>{f.label}</b><small>{f.detail}</small></span>
        </label>
      ))}
      {admin === false && <small>Seuls les admins peuvent changer la déco.</small>}
      {error && <small role="alert" className="festive-error">{error}</small>}
    </div>
  )
}

// Hasard fixe : le même à chaque affichage
const rnd = (i: number, k: number) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return Math.round((x - Math.floor(x)) * 100) / 100 }
const vars = (o: Record<string, string>) => o as CSSProperties
const GOLD = ['#e3b341', '#f5d27a', '#c9952b', '#f8e7b0', '#d1d5db']
const PASTEL = ['#f9a8d4', '#a5b4fc', '#86efac', '#fde047', '#fdba74']

function Falling({ count, kind }: { count: number; kind: 'flake' | 'petal' | 'confetti' }) {
  return <>{Array.from({ length: count }, (_, i) => {
    const size = kind === 'flake' ? 4 + rnd(i, 1) * 8 : 8 + rnd(i, 1) * 7
    const time = 11 + rnd(i, 2) * 13
    return <i key={i} className={`festive-${kind}`} style={vars({
      left: `${rnd(i, 3) * 100}%`, width: `${size}px`, height: `${size}px`, '--fall': `${time}s`, '--late': `${-rnd(i, 4) * time}s`,
      '--drift': `${-50 + rnd(i, 5) * 100}px`, '--seen': `${0.45 + rnd(i, 6) * 0.45}`, ...(kind === 'petal' ? { background: PASTEL[i % 3] } : kind === 'confetti' ? { background: GOLD[i % 5], height: `${size / 2}px` } : {}),
    })} />
  })}</>
}

/** Œuf décoré, centré en (x, y). */
function Egg({ x, y, color, r = 6 }: { x: number; y: number; color: string; r?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${r / 6})`}>
    <path d="M0-8C3.6-8 6-2.6 6 1.4A6 6 0 0 1-6 1.4C-6-2.6-3.6-8 0-8Z" fill={color} stroke="rgba(15,23,42,.18)" strokeWidth=".6" />
    <path d="M-5.6 0l1.9-1.6L-1.8 0 0-1.6 1.8 0l1.9-1.6L5.6 0" fill="none" stroke="#fff" strokeWidth="1.2" /><path d="M-4.6 4h9.2" stroke="#fff" strokeWidth="1" strokeDasharray="1.4 1.4" />
  </g>
}

/** Guirlande en haut de l'écran, dessinée par morceaux de 112 px. */
function Garland({ theme }: { theme: string }) {
  return <div className="festive-garland">{Array.from({ length: 34 }, (_, s) => (
    <svg key={s} width="112" height="46" viewBox="0 0 112 46">{theme === 'paques' ? <EggSwag s={s} /> : <StarSwag s={s} />}</svg>
  ))}</div>
}

/** Points d'une guirlande de 112 px de large, creusée de `dip`. */
const swag = (n: number, dip: number) => Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n; return [Math.round(t * 1120) / 10, Math.round(4 * dip * t * (1 - t) * 10) / 10] as const })

function EggSwag({ s }: { s: number }) {
  return <>
    <path d="M0 0Q56 26 112 0" fill="none" stroke="#d6a77a" strokeWidth="1.6" />
    {swag(4, 13).map(([x, y], i) => <g key={i} className="festive-swing" style={vars({ transformOrigin: `${x}px ${y}px`, '--late': `${-((s * 4 + i) % 4) * 0.7}s` })}>
      <path d={`M${x} ${y}v5`} stroke="#d6a77a" /><Egg x={x} y={y + 12} color={PASTEL[(s * 4 + i) % 5]} />
    </g>)}
  </>
}

/** Étoiles et pampilles dorées. */
function StarSwag({ s }: { s: number }) {
  return <>
    <path d="M0 0Q56 22 112 0" fill="none" stroke="#c9952b" strokeWidth="1.2" />
    {swag(5, 11).map(([x, y], i) => { const n = s * 5 + i, drop = 5 + (n % 3) * 5; return <g key={i} className="festive-swing" style={vars({ transformOrigin: `${x}px ${y}px`, '--late': `${-(n % 4) * 0.7}s` })}>
      <path d={`M${x} ${y}v${drop}`} stroke="#c9952b" strokeWidth=".8" />
      <g transform={`translate(${x} ${y + drop + 5})`} fill={GOLD[n % 5]} stroke="rgba(120,83,15,.35)" strokeWidth=".5">{n % 2 ? <circle r="4" /> : <path d="m0-7 2 4.6 5 .5-3.800 3.300 1.200 4.900L0 3.700l-4.400 2.600 1.200-4.900L-7-1.900l5-.5Z" />}</g>
    </g> })}
  </>
}

/** Feux d'artifice : `spots` points de départ, jamais tous en même temps. */
function Fireworks() {
  return <>{[[30, 24, 0], [72, 18, 2.3], [52, 34, 4.6], [88, 40, 6.4], [16, 46, 8]].map(([x, y, late], k) => (
    <span key={k} className="festive-burst" style={vars({ left: `${x}%`, top: `${y}%`, '--late': `${late}s` })}>
      {Array.from({ length: 28 }, (_, i) => <i key={i} style={vars({ background: i % 2 ? GOLD[k % 3] : ['#ec4899', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7'][k], '--turn': `${i * (360 / 14)}deg`, '--reach': `${i < 14 ? -92 : -54}px` })} />)}
    </span>
  ))}</>
}

/** L'année en chiffres dorés ; suit le calendrier même si l'app reste ouverte au Nouvel An. */
function YearScene() {
  const [year, setYear] = useState(() => festiveYear())
  useEffect(() => { const t = setInterval(() => setYear(festiveYear()), 60_000); return () => clearInterval(t) }, [])
  const glass = (x: number, turn: number) => <g transform={`translate(${x} 62) rotate(${turn})`}><path d="M-5-40H5q1 20-5 22-6-2-5-22Z" fill="#fdf6df" stroke="#c9952b" /><path d="M-4.800-33h9.600q0 13-4.800 15-4.800-2-4.800-15Z" fill="#f5d27a" /><path d="M0-18V-2M-6-1H6" stroke="#c9952b" strokeWidth="1.500" />{[0, 1, 2].map((i) => <circle key={i} className="festive-bubble" cx={i * 2 - 2} cy="-21" r="1" fill="#fff" style={vars({ '--late': `${-i * 0.6}s` })} />)}</g>
  return <svg className="festive-scene" width="300" height="66" viewBox="0 0 300 66">
    <defs><linearGradient id="festive-gold" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#f8e0a0" /><stop offset=".5" stopColor="#d9a534" /><stop offset="1" stopColor="#a87820" /></linearGradient></defs>
    {glass(26, 8)}{glass(48, -8)}
    <text x="72" y="22" fontSize="13" fontStyle="italic" fontFamily="Georgia, serif" fill="#a87820">Bonne année</text>
    <text x="70" y="61" fontSize="44" fontWeight="800" fontFamily="Georgia, serif" letterSpacing="2" fill="url(#festive-gold)" stroke="#8a6016" strokeWidth=".6">{year}</text>
    {[[190, 22, 1.2], [204, 44, 0.8], [66, 34, 0.7]].map(([x, y, k], i) => <g key={i} transform={`translate(${x} ${y}) scale(${k})`}><path className="festive-bulb" d="M0-9 2-2 9 0 2 2 0 9-2 2-9 0-2-2Z" fill="#e3b341" style={vars({ '--late': `${-i * 0.8}s` })} /></g>)}
  </svg>
}

const EggScene = () => <svg className="festive-scene" width="230" height="92" viewBox="0 0 230 92">
  <path d="M0 92V80Q50 64 110 75T230 78V92Z" fill="#86efac" /><path d="M0 92V86Q70 74 130 83T230 85V92Z" fill="#4ade80" />
  {[14, 22, 96, 104, 160, 214, 221].map((x, i) => <path key={i} d={`M${x} 80q-1-7-4-10m4 10q1-8 4-11`} stroke="#16a34a" strokeWidth="1.600" fill="none" />)}
  {[[34, '#f472b6'], [186, '#fbbf24'], [204, '#a78bfa']].map(([x, c], i) => <g key={i} className="festive-swing" style={vars({ transformOrigin: `${x}px 80px`, '--late': `${-i}s` })}>
    <path d={`M${x} 80V56`} stroke="#16a34a" strokeWidth="2" /><path d={`M${Number(x) - 7} 44q0 13 7 13t7-13l-4 4-3-6-3 6Z`} fill={c as string} />
  </g>)}
  <Egg x={62} y={66} color="#f9a8d4" r={13} /><Egg x={84} y={71} color="#a5b4fc" r={10} /><Egg x={172} y={74} color="#fde047" r={8} />
  <g className="festive-peek"><circle cx="128" cy="56" r="11" fill="#fde047" /><circle cx="124.500" cy="54" r="1.500" /><circle cx="131.500" cy="54" r="1.500" /><path d="m125.500 57 2.500 4 2.500-4Z" fill="#f97316" /></g>
  <path d="M113 66q0 18 15 18t15-18l-5 4-5-5-5 5-5-5-5 5Z" fill="#fff" stroke="#cbd5e1" />
</svg>

/** À poser une seule fois, à côté du contenu : ne capte jamais les clics. */
export function Festive({ client }: { client: any }) {
  const on = useFestive(client)
  const theme = FESTIVE.find((f) => on.includes(f.key))?.key
  if (!theme) return null
  return (
    <div className="festive" aria-hidden="true">
      {theme === 'noel' && <Falling kind="flake" count={30} />}
      {theme === 'nouvel_an' && <><Falling kind="confetti" count={30} /><Fireworks /></>}
      {theme === 'paques' && <><Falling kind="petal" count={18} /><span className="festive-bunny"><span>🐇</span></span></>}
      {theme !== 'noel' && <><Garland theme={theme} /><div className="festive-ground">{theme === 'nouvel_an' ? <YearScene /> : <EggScene />}</div></>}
    </div>
  )
}

// ── Bannière de Noël ─────────────────────────────────────────────────────────
type Kind = 'ball' | 'drop' | 'onion' | 'bell' | 'heart' | 'star' | 'flake' | 'tree'
const WHITE = '#fdf3ef', STAR = 'm0-10 2.900 6.400 7 .8-5.200 4.700 1.400 6.900L0 5.300-6.100 8.800-4.700 1.900-9.900-2.800l7-.8Z'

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
  }
}

/** Petits personnages : assis, qui grimpe au fil, ou suspendu. (0, 0) = là où ils s'appuient. */
function Person({ pose, coat }: { pose: 'sit' | 'climb' | 'hang'; coat: string }) {
  const skin = '#f3b58d', limb = { fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  const head = (x: number, y: number) => <g transform={`translate(${x} ${y})`}><circle r="3.600" fill={skin} /><path d="M-4-.800C-4-6 4-6 4-.800Z" fill="#c2512a" /><path d="M-4.200-.800h8.400" stroke={WHITE} strokeWidth="1.600" /><circle cy="-5.300" r="1.500" fill={WHITE} /></g>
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

type Hung = [x: number, y: number, kind: Kind, color: 'copper' | 'green' | 'white', scale: number, person?: 'sit' | 'climb' | 'hang']
// Mesuré depuis le titre vers le bord de l'écran
const LEFT: Hung[] = [
  [26, 70, 'onion', 'copper', 0.8], [76, 78, 'bell', 'green', 1, 'climb'], [128, 46, 'heart', 'copper', 0.9], [166, 88, 'drop', 'white', 0.9], [214, 50, 'ball', 'copper', 0.6], [252, 96, 'tree', 'white', 1],
  [300, 74, 'ball', 'green', 1, 'sit'], [346, 40, 'star', 'copper', 1], [388, 72, 'drop', 'copper', 0.85], [434, 52, 'flake', 'green', 1], [476, 92, 'ball', 'white', 0.75], [524, 56, 'bell', 'copper', 0.75], [572, 84, 'onion', 'green', 0.9],
  [618, 44, 'heart', 'white', 0.8], [662, 80, 'ball', 'copper', 0.9, 'hang'], [712, 50, 'star', 'green', 1], [756, 84, 'drop', 'white', 0.8],
]
const RIGHT: Hung[] = [
  [28, 56, 'flake', 'green', 1], [78, 84, 'ball', 'white', 1, 'sit'], [128, 48, 'onion', 'green', 0.8], [172, 92, 'tree', 'copper', 1], [214, 44, 'heart', 'white', 0.8], [258, 76, 'bell', 'copper', 0.9], [308, 54, 'star', 'green', 1],
  [350, 72, 'ball', 'green', 0.9, 'hang'], [400, 42, 'ball', 'white', 0.5], [442, 86, 'drop', 'copper', 0.9], [490, 52, 'heart', 'copper', 0.9], [534, 84, 'bell', 'white', 0.8, 'climb'], [584, 48, 'flake', 'green', 0.9], [628, 88, 'onion', 'copper', 0.9],
  [676, 56, 'ball', 'green', 0.7], [722, 92, 'tree', 'white', 1], [764, 50, 'star', 'copper', 0.9],
]

function Ornaments({ side }: { side: 'left' | 'right' }) {
  const paint = (c: string) => c === 'white' ? WHITE : `url(#festive-${c}-${side})`
  const drawing = <svg width="790" height="150" viewBox="0 0 790 150">
    <defs>
      <linearGradient id={`festive-copper-${side}`}><stop stopColor="#f2955a" /><stop offset="1" stopColor="#8f3a1c" /></linearGradient>
      <linearGradient id={`festive-green-${side}`}><stop stopColor="#4bab88" /><stop offset="1" stopColor="#2a705b" /></linearGradient>
    </defs>
    {Array.from({ length: 34 }, (_, i) => <path key={i} className="festive-bulb" d="M0-4 1-1 4 0 1 1 0 4-1 1-4 0-1-1Z" fill={['#fff', '#e08a55', '#4bab88'][i % 3]} transform={`translate(${Math.round(rnd(i, 7) * 780)} ${Math.round(12 + rnd(i, 8) * 126)}) scale(${0.5 + rnd(i, 9) * 0.6})`} style={vars({ '--late': `${-rnd(i, 4) * 2.5}s` })} />)}
    {(side === 'left' ? LEFT : RIGHT).map(([away, y, kind, color, scale, person], i) => {
      const x = side === 'left' ? 790 - away : away
      const top = y - scale * ({ ball: 25, drop: 34, onion: 19, bell: 32, heart: 7, star: 10, flake: 13, tree: 19 })[kind]
      const coat = color === 'green' ? '#d2693a' : '#3a9375'
      return <g key={i} className="festive-swing" style={vars({ transformOrigin: `${x}px 0px`, '--late': `${-rnd(i, 2) * 6}s`, '--swing': `${person ? 2 : 3.500}deg` })}>
        <path d={`M${x} 0V${top}`} stroke="#fff" strokeWidth="1.500" strokeDasharray="0 5" strokeLinecap="round" opacity=".75" />
        <g transform={`translate(${x} ${y}) scale(${scale})`}><Shape kind={kind} fill={paint(color)} line={color === 'white' ? '#3a9375' : WHITE} /></g>
        {person && <g transform={`translate(${person === 'sit' ? x + 8 : x} ${person === 'sit' ? y - scale * 19 : person === 'climb' ? top - 20 : y + scale * 20})`}><Person pose={person} coat={coat} /></g>}
      </g>
    })}
  </svg>
  return <div className={`festive-side festive-${side}`}>{drawing}{drawing}</div> // la copie ne sert qu'aux très grands écrans
}

/** Bannière de Noël, à poser en haut du contenu : elle défile avec la page et ne recouvre rien. */
export function FestiveBanner({ client }: { client: any }) {
  if (!useFestive(client).includes('noel')) return null
  return (
    <div className="festive-banner" aria-hidden="true" data-still="">
      <Ornaments side="left" />
      <div className="festive-title"><small>JOYEUX</small><b>Noël</b><small>À TOUTE L’ÉQUIPE</small></div>
      <Ornaments side="right" />
    </div>
  )
}
