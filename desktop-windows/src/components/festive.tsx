'use client'
// Déco de fête, commune à toute l'équipe. Fichier identique sur le site et dans l'app (comme festive.css).
import { useCallback, useEffect, useState, type CSSProperties } from 'react'
import './festive.css'

/* eslint-disable @typescript-eslint/no-explicit-any */
export const FESTIVE = [
  { key: 'noel', label: 'Noël', emoji: '🎄', detail: 'Neige, guirlande lumineuse et passage du traîneau' },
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

/** Cases à cocher des Paramètres. */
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
          <input type="checkbox" disabled={!admin || busy !== null} checked={busy === f.key ? !themes.includes(f.key) : themes.includes(f.key)} onChange={(e) => toggle(f.key, e.target.checked)} />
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
const BULBS = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#ec4899']
const PASTEL = ['#f9a8d4', '#a5b4fc', '#86efac', '#fde047', '#fdba74']

function Falling({ count, kind }: { count: number; kind: 'flake' | 'petal' }) {
  return <>{Array.from({ length: count }, (_, i) => {
    const size = kind === 'flake' ? 4 + rnd(i, 1) * 8 : 8 + rnd(i, 1) * 7
    const time = 11 + rnd(i, 2) * 13
    return <i key={i} className={`festive-${kind}`} style={vars({
      left: `${rnd(i, 3) * 100}%`, width: `${size}px`, height: `${size}px`, '--fall': `${time}s`, '--late': `${-rnd(i, 4) * time}s`,
      '--drift': `${-50 + rnd(i, 5) * 100}px`, '--seen': `${0.45 + rnd(i, 6) * 0.45}`, ...(kind === 'petal' ? { background: PASTEL[i % 3] } : {}),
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

/** Guirlande en haut : ampoules à Noël, œufs à Pâques, alternés si les deux sont cochés. */
function Garland({ themes }: { themes: string[] }) {
  return <div className="festive-garland">{Array.from({ length: 34 }, (_, s) => {
    const noel = themes[s % themes.length] === 'noel'
    return <svg key={s} width="112" height="40" viewBox="0 0 112 40">
      <path d="M0 0Q56 26 112 0" fill="none" stroke={noel ? '#166534' : '#d6a77a'} strokeWidth="1.6" />
      {[[14, 6], [42, 12], [70, 12], [98, 6]].map(([x, y], i) => {
        const n = s * 4 + i
        return noel
          ? <g key={i} className="festive-bulb" style={vars({ color: BULBS[n % 5], '--late': `${-(n % 5) * 0.5}s` })}>
            <rect x={x - 2} y={y - 1} width="4" height="4" rx="1" fill="#166534" /><path d={`M${x} ${y + 14}c-4-3-4.4-6-3.4-8.6a3 3 0 0 1 6.8 0c1 2.6.6 5.6-3.4 8.6Z`} fill="currentColor" />
          </g>
          : <g key={i} className="festive-swing" style={vars({ transformOrigin: `${x}px ${y}px`, '--late': `${-(n % 4) * 0.7}s` })}>
            <path d={`M${x} ${y}v5`} stroke="#d6a77a" /><Egg x={x} y={y + 12} color={PASTEL[n % 5]} />
          </g>
      })}
    </svg>
  })}</div>
}

const SnowScene = () => <svg className="festive-scene" width="230" height="92" viewBox="0 0 230 92">
  <path d="M0 92V80Q40 62 92 74T230 78V92Z" fill="#e8f1fb" stroke="#cfe0f2" />
  <g><rect x="43" y="66" width="8" height="10" fill="#92400e" /><path d="M47 8 27 36h10L22 54h11L16 70h62L61 54h11L57 36h10Z" fill="#15803d" /><path d="M36 37q11 7 22 0M30 55q17 9 34 0" stroke="#fbbf24" strokeWidth="1.6" fill="none" /></g>
  {[[40, 30], [53, 47], [35, 49], [47, 61], [63, 64], [29, 64]].map(([x, y], i) => <circle key={i} className="festive-bulb" cx={x} cy={y} r="2.8" style={vars({ color: BULBS[i % 5], '--late': `${-i * 0.4}s` })} fill="currentColor" />)}
  <path className="festive-star" d="m47 0 2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L39 5.700l5.600-.7Z" fill="#fbbf24" />
  <g stroke="#b6cbe2"><circle cx="130" cy="66" r="14" fill="#fff" /><circle cx="130" cy="43" r="10" fill="#fff" /></g>
  <path d="M120 35h20M124 35V24h12v11Z" fill="#1e293b" stroke="#1e293b" strokeWidth="2" /><circle cx="126.500" cy="41" r="1.300" /><circle cx="133.500" cy="41" r="1.300" /><path d="m130 44 8 2-8 1Z" fill="#f97316" />
  <path d="M121 51q9 5 18 0l-2 4 4 9-5 1-2-9Z" fill="#dc2626" /><path d="m117 60-10-7m36 7 10-8" stroke="#78350f" strokeWidth="1.800" />
  <g><rect x="168" y="62" width="22" height="17" rx="1.500" fill="#dc2626" /><path d="M179 62v17M168 68h22" stroke="#fde68a" strokeWidth="3" /><path d="M179 62c-9-9-12 0 0 0 12 0 9-9 0 0Z" fill="#fde68a" /><rect x="194" y="67" width="15" height="13" rx="1.500" fill="#2563eb" /><path d="M201.500 67v13" stroke="#fff" strokeWidth="2.500" /></g>
</svg>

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
  const themes = FESTIVE.map((f) => f.key).filter((k) => on.includes(k))
  if (themes.length === 0) return null
  const both = themes.length > 1
  return (
    <div className="festive" aria-hidden="true">
      {themes.includes('noel') && <><Falling kind="flake" count={both ? 22 : 36} /><span className="festive-sleigh">🦌🦌🛷🎅</span></>}
      {themes.includes('paques') && <><Falling kind="petal" count={both ? 10 : 18} /><span className="festive-bunny"><span>🐇</span></span></>}
      <Garland themes={themes} />
      <div className="festive-ground">{themes.includes('noel') && <SnowScene />}{themes.includes('paques') && <EggScene />}</div>
    </div>
  )
}
