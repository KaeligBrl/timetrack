// Verrou de la page Identifiants. Copie identique dans desktop-windows.
// Le serveur décide : sans jeton valide il ne renvoie rien. Ici, on garde le jeton en mémoire seulement (jamais sur le disque).
import { useEffect, useState } from 'react'

type Call = <T>(body: Record<string, unknown>) => Promise<T>
export type Unlocked = { unlock: string; seconds: number }

let token = '', until = 0
const listeners = new Set<() => void>()
const changed = () => listeners.forEach((f) => f())

function forget() { token = ''; until = 0; changed() }
export function secondsLeft(): number {
  if (token && Date.now() >= until) { token = ''; until = 0 }
  return token ? Math.ceil((until - Date.now()) / 1000) : 0
}

/** Joint le jeton à chaque appel ; si le serveur répond « verrouillé », l'écran se verrouille aussi. */
export const withUnlock = (call: Call): Call => async <T,>(body: Record<string, unknown>) => {
  const sent = token
  try { return await call<T>({ ...body, unlock: sent }) } catch (e) {
    if ((e as { locked?: boolean }).locked && sent === token) forget()
    throw e
  }
}
export function opened(r: Unlocked) { token = r.unlock; until = Date.now() + r.seconds * 1000; changed() }
export function lockNow(call: Call) {
  const closing = token ? call({ action: 'lock' }) : Promise.resolve() // le jeton part avec l'appel, puis on l'oublie
  forget()
  return closing.catch(() => undefined) // hors ligne : il expire seul
}

/** Le serveur prolonge de 5 minutes, dans la limite de 30 minutes depuis l'ouverture. */
async function extend(call: Call) {
  const sent = token
  const r = await call<{ seconds: number }>({ action: 'extend' })
  if (sent === token && r.seconds > 0) { until = Date.now() + r.seconds * 1000; changed() }
}

/** Secondes avant verrouillage ; 0 = verrouillé. Juste aussi après une mise en veille.
 *  Taper ou cliquer sur la page repousse le verrouillage (au plus une demande toutes les 30 s). */
export function useVaultLock(call: Call): number {
  const [left, setLeft] = useState(secondsLeft) // juste dès le premier affichage
  useEffect(() => {
    let last = Date.now()
    const active = () => {
      if (!secondsLeft() || Date.now() - last < 30_000) return
      last = Date.now()
      extend(call).catch(() => undefined) // refus ou hors ligne : le délai en cours continue
    }
    const events = ['keydown', 'pointerdown', 'input'] as const
    events.forEach((e) => window.addEventListener(e, active, true))
    return () => events.forEach((e) => window.removeEventListener(e, active, true))
  }, [call])
  useEffect(() => {
    const tick = () => setLeft(secondsLeft())
    tick(); listeners.add(tick)
    const t = setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => { listeners.delete(tick); clearInterval(t); document.removeEventListener('visibilitychange', tick) }
  }, [])
  return left
}
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
