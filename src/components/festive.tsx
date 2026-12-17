'use client'
// Déco de fête, commune à toute l'équipe. Fichier identique sur le site et dans l'app (comme festive.css).
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import './festive.css'

/* eslint-disable @typescript-eslint/no-explicit-any */
export const FESTIVE = [
  { key: 'noel', label: 'Noël', emoji: '🎄', detail: 'Neige, branches de sapin lumineuses, clochettes et passage du traîneau' },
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
    <svg key={s} width="112" height="46" viewBox="0 0 112 46">{theme === 'noel' ? <FirSwag s={s} /> : theme === 'paques' ? <EggSwag s={s} /> : <StarSwag s={s} />}</svg>
  ))}</div>
}

/** Points d'une guirlande de 112 px de large, creusée de `dip`. */
const swag = (n: number, dip: number) => Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n; return [Math.round(t * 1120) / 10, Math.round(4 * dip * t * (1 - t) * 10) / 10] as const })

/** Branche de sapin, lumières dorées, boules rouges et or ; clochettes à chaque jonction. */
function FirSwag({ s }: { s: number }) {
  return <>
    {swag(28, 13).map(([x, y], i) => <path key={i} d={`M${x} ${y}l${-5 - rnd(i, 1) * 3} ${5 + rnd(i, 2) * 5}M${x} ${y}l${5 + rnd(i, 3) * 3} ${5 + rnd(i, 4) * 5}M${x} ${y}l${rnd(i, 5) * 6 - 3} ${8 + rnd(i, 6) * 4}`} stroke={['#14532d', '#166534', '#1f7a43'][i % 3]} strokeWidth="2" strokeLinecap="round" />)}
    {swag(6, 13).map(([x, y], i) => <circle key={i} className="festive-bulb" cx={x} cy={y + 6} r="2" fill="#ffe08a" style={vars({ '--late': `${-((s * 6 + i) % 5) * 0.5}s` })} />)}
    {[[34, 10, '#b91c1c'], [56, 13, '#d4a24a'], [78, 10, '#b91c1c']].map(([x, y, c], i) => <g key={i} className="festive-swing" style={vars({ transformOrigin: `${x}px ${y}px`, '--late': `${-((s + i) % 4) * 0.8}s` })}>
      <path d={`M${x} ${y}v7`} stroke="#d4a24a" /><rect x={Number(x) - 1.5} y={Number(y) + 6} width="3" height="2.5" fill="#d4a24a" /><circle cx={x} cy={Number(y) + 14} r="6" fill={c as string} /><ellipse cx={Number(x) - 2} cy={Number(y) + 12} rx="1.6" ry="2.2" fill="#fff" opacity=".55" />
    </g>)}
    <g className="festive-swing" style={vars({ transformOrigin: '0px 2px', '--late': `${-(s % 3)}s` })}>
      <path d="M-8 22c2-2 2-5 2-8a6 6 0 0 1 12 0c0 3 0 6 2 8Z" fill="#d4a24a" stroke="#a87820" strokeWidth=".8" /><circle cy="24" r="2.2" fill="#a87820" />
      <path d="M0 7c-9-8-13 3 0 0 13 3 9-8 0 0Zm0 0-5 7m5-7 5 7" fill="#b91c1c" stroke="#b91c1c" strokeWidth="1.6" />
    </g>
  </>
}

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

const Fir = ({ x, h }: { x: number; h: number }) => <g transform={`translate(${x} 62) scale(${h / 40})`}>
  <path d="M-2 0v-6h4v6Z" fill="#78350f" /><path d="M0-40-9-26h4l-8 11h5l-8 11h32L8-15h5L5-26h4Z" fill="#1f6b3e" /><path d="M0-40-5-32q5 3 10 0ZM-9-19q9 5 18 0l-4-6q-5 3-10 0Z" fill="#fff" opacity=".85" />
</g>

const SnowScene = () => <svg className="festive-scene" width="430" height="66" viewBox="0 0 430 66">
  <path d="M0 66V56Q60 40 140 52T290 50 430 58V66Z" fill="#dbe9f8" />
  <Fir x={226} h={30} /><Fir x={250} h={40} /><Fir x={276} h={26} /><Fir x={338} h={34} /><Fir x={360} h={24} />
  <g transform="translate(290 30)"><path d="M2 14h30v18H2Z" fill="#b91c1c" /><path d="m-3 15 20-15 20 15Z" fill="#fff" stroke="#cfe0f2" /><path d="M13 21h8v11h-8Z" fill="#7c2d12" /><path className="festive-glow" d="M5 19h5v5H5Zm19 0h5v5h-5Z" fill="#ffe08a" /></g>
  <path d="M0 66V60Q80 48 170 58T430 60V66Z" fill="#f4f9ff" stroke="#d3e3f4" />
  <g transform="translate(40 60)"><path d="M-4 0v-7h8v7Z" fill="#78350f" /><path d="M0-56-13-37h6l-11 15h7l-12 16h46L11-22h7L7-37h6Z" fill="#14532d" /><path d="M-9-39q10 7 18 0M-13-24q14 8 26 0M-17-8q17 8 34 0" stroke="#d4a24a" strokeWidth="1.500" fill="none" />
    {[[-4, -32], [5, -28], [-8, -17], [2, -14], [10, -13], [-13, -5], [0, -2], [13, -5]].map(([x, y], i) => <circle key={i} className="festive-bulb" cx={x} cy={y} r="2.300" style={vars({ '--late': `${-i * 0.4}s` })} fill={['#ffe08a', '#dc2626', '#f5d27a'][i % 3]} />)}
    <path className="festive-star" d="m0-63 2.200 4.600 5 .6-3.700 3.500 1 5L0-51.800l-4.500 2.500 1-5L-7.200-57.800l5-.6Z" fill="#e3b341" /></g>
  <g transform="translate(108 60)"><g stroke="#b6cbe2"><circle cy="-9" r="10" fill="#fff" /><circle cy="-25" r="7" fill="#fff" /></g><path d="M-7-31H7M-4-31v-8h8v8Z" fill="#1e293b" stroke="#1e293b" strokeWidth="1.500" /><path d="M-4-33h8" stroke="#b91c1c" strokeWidth="1.500" /><circle cx="-2.500" cy="-26" r="1" /><circle cx="2.500" cy="-26" r="1" /><path d="m0-24 6 1.500-6 .7Z" fill="#f97316" /><path d="M-6-20q6 3.500 12 0l-1 3 2 6-3.500.5-1-6Z" fill="#b91c1c" /></g>
  <g transform="translate(74 60)"><path d="M-9-13H9V0H-9Z" fill="#b91c1c" /><path d="M0-13V0M-9-8H9" stroke="#e3b341" strokeWidth="2.200" /><path d="M0-13c-7-7-9 0 0 0 9 0 7-7 0 0Z" fill="#e3b341" /></g>
</svg>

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
      {theme === 'noel' && <><Falling kind="flake" count={36} /><span className="festive-sleigh">🦌🦌🛷🎅</span></>}
      {theme === 'nouvel_an' && <><Falling kind="confetti" count={30} /><Fireworks /></>}
      {theme === 'paques' && <><Falling kind="petal" count={18} /><span className="festive-bunny"><span>🐇</span></span></>}
      <Garland theme={theme} />
      <div className="festive-ground">{theme === 'noel' ? <SnowScene /> : theme === 'nouvel_an' ? <YearScene /> : <EggScene />}</div>
    </div>
  )
}
