'use client'
// Fichier identique sur le site et dans l'app (comme code-boxes.css).
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import './code-boxes.css'

/** Saisie → anneau qui tourne pendant la vérification → vert → les cases se rejoignent en une seule. */
export type CodePhase = 'input' | 'ring' | 'ok' | 'fold'

const LIFT = 350, TURN = 1100, GREEN = 350, FOLD = 950 // durées reprises dans code-boxes.css
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/** `verify` lève une erreur si le code est refusé ; `done` est appelé une fois l'animation finie. */
export function useCodeCheck(verify: (code: string) => Promise<void>, done: () => void) {
  const [code, setCode] = useState('')
  const [phase, setPhase] = useState<CodePhase>('input')
  const [error, setError] = useState<string | null>(null)
  const running = useRef(false)

  async function check(c: string) {
    if (running.current || c.length !== 6) return
    running.current = true
    setError(null); setPhase('ring')
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const start = performance.now()
    const failure = await verify(c).then(() => null, (e: unknown) => (e instanceof Error ? e.message : String(e)))
    // Finit le tour en cours : l'anneau s'arrête toujours droit
    if (!calm) { const spent = performance.now() - start - LIFT; await wait(Math.max(1, Math.ceil(spent / TURN)) * TURN - spent) }
    if (failure !== null) { setError(failure); setCode(''); setPhase('input'); running.current = false; return }
    if (!calm) { setPhase('ok'); await wait(GREEN); setPhase('fold'); await wait(FOLD) }
    done()
  }
  function change(v: string) { if (running.current) return; setCode(v); if (v) setError(null); check(v) }
  return { code, phase, error, busy: phase !== 'input', change, submit: () => check(code) }
}

/** Six cases ; un seul vrai champ par-dessus, pour garder le collage et le remplissage automatique du code. */
export function CodeBoxes({ value, phase, invalid, onChange }: { value: string; phase: CodePhase; invalid: boolean; onChange: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const busy = phase !== 'input'
  useEffect(() => { if (!busy) ref.current?.focus() }, [busy]) // revient dans le champ après une erreur
  return (
    <div className="otp" data-phase={phase} data-invalid={invalid || undefined}>
      <input ref={ref} aria-label="Code à 6 chiffres" aria-invalid={invalid} inputMode="numeric" autoComplete="one-time-code" disabled={busy} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))} />
      <div className="otp-ring" aria-hidden="true">
        {Array.from({ length: 6 }, (_, i) => {
          const a = (i * Math.PI) / 3
          const place = { '--i': i, '--gap': i < 3 ? '-6px' : '6px', '--rx': `${(Math.sin(a) * 66).toFixed(2)}px`, '--ry': `${(-Math.cos(a) * 66).toFixed(2)}px` } as CSSProperties
          return <span key={i} style={place} className={`otp-box${value[i] ? ' filled' : ''}${i === Math.min(value.length, 5) ? ' next' : ''}`}>{value[i] ?? ''}</span>
        })}
      </div>
      <svg className="otp-done" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5 10 17.5 19 7.5" /></svg>
      <span role="status" className="otp-status">{phase === 'ring' ? 'Vérification en cours' : busy ? 'Code vérifié' : ''}</span>
    </div>
  )
}
