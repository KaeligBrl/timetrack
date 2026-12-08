/** Durée d'une journée de travail, utilisée pour convertir jours ↔ heures. */
export const HOURS_PER_DAY = 7
export type AllocUnit = 'h' | 'j'
export const toHours = (value: number, unit: AllocUnit) => (unit === 'j' ? value * HOURS_PER_DAY : value)
const fmt = (n: number) => (Math.round(n * 100) / 100).toLocaleString('fr-FR')
/** « 14h · 2 j » */
export const formatAlloc = (hours: number) => `${fmt(hours)}h · ${fmt(hours / HOURS_PER_DAY)} j`
