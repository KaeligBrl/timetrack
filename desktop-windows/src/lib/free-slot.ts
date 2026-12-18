/**
 * Ajout manuel « en durée » : on cherche le premier créneau libre du jour,
 * à partir de 9 h, pour ne pas tomber sur une entrée déjà saisie.
 * busy : entrées existantes (fin null = chrono en cours).
 */
export type Busy = { started_at: string; ended_at: string | null }

export function freeSlotStart(day: Date, seconds: number, busy: Busy[]): Date {
  const ms = seconds * 1000
  const list = busy
    .map((b) => ({ s: Date.parse(b.started_at), e: b.ended_at ? Date.parse(b.ended_at) : Infinity }))
    .sort((a, b) => a.s - b.s)
  const from = (h: number) => {
    let t = new Date(day).setHours(h, 0, 0, 0)
    for (const b of list) if (b.s < t + ms && b.e > t) t = b.e
    return t
  }
  const dayEnd = new Date(day).setHours(24, 0, 0, 0)
  for (const h of [9, 0]) { // d'abord à partir de 9 h, sinon plus tôt dans la journée
    const t = from(h)
    if (Number.isFinite(t) && t + ms <= dayEnd) return new Date(t)
  }
  return new Date(from(9)) // journée pleine : le serveur refusera, avec le message habituel
}

/** Bornes de la journée, pour aller chercher les entrées existantes. */
export function dayRange(day: Date): { from: string; to: string } {
  const a = new Date(day); a.setHours(0, 0, 0, 0)
  const b = new Date(a); b.setDate(b.getDate() + 1)
  return { from: a.toISOString(), to: b.toISOString() }
}
