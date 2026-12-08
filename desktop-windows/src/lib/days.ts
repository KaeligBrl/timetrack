/** Durée d'une journée de travail, utilisée pour convertir jours ↔ heures. */
export const HOURS_PER_DAY = 7
const num = (s: string | null | undefined) => {
  const n = parseFloat(String(s ?? '').replace(',', '.'))
  return Number.isFinite(n) && n >= 0 ? n : 0
}
/** « 1,5 » jours + « 1 » heure → heures totales. */
export const daysHoursToHours = (days: string | null | undefined, hours: string | null | undefined) =>
  num(days) * HOURS_PER_DAY + num(hours)
/** 15 h → { days: 2, hours: 1 } */
export const splitHours = (total: number) => {
  const days = Math.floor(total / HOURS_PER_DAY + 1e-9)
  return { days, hours: Math.round((total - days * HOURS_PER_DAY) * 100) / 100 }
}
const fmt = (n: number) => (Math.round(n * 100) / 100).toLocaleString('fr-FR')
/** « 15h · 2 j 1 h » */
export const formatAlloc = (hours: number) => {
  const { days, hours: h } = splitHours(hours)
  const parts = [days ? `${days} j` : '', h ? `${fmt(h)} h` : ''].filter(Boolean).join(' ')
  return days ? `${fmt(hours)}h · ${parts}` : `${fmt(hours)}h`
}
