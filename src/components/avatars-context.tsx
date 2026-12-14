'use client'
import { createContext, useContext, type ReactNode } from 'react'

/** Photos de profil de toute l'équipe (id → URL), chargées une fois par le layout. */
const Ctx = createContext<Record<string, string>>({})
export function AvatarsProvider({ urls, children }: { urls: Record<string, string>; children: ReactNode }) {
  return <Ctx.Provider value={urls}>{children}</Ctx.Provider>
}

/** Photo de la personne si elle en a une, sinon sa pastille de couleur (comme avant). */
export function PersonDot({ id, name, color, size = 16, dot = 8 }: { id?: string | null; name?: string; color?: string | null; size?: number; dot?: number }) {
  const urls = useContext(Ctx)
  const src = id ? urls[id] : null
  return src
    ? <img src={src} alt={name ?? ''} title={name} style={{ width: size, height: size }} className="inline-block shrink-0 rounded-full object-cover" />
    : <span title={name} style={{ width: dot, height: dot, background: color ?? '#94a3b8' }} className="inline-block shrink-0 rounded-full" />
}
