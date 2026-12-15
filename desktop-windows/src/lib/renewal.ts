// Accompagnements au mois, au trimestre, à l'année. Copie identique dans desktop-windows.

export interface Accompaniment {
  id: string; client: string | null; subject: string; months: number; end_date: string | null; notes: string | null; ended: boolean
  member_ids: string[]
  /** Dates des rendez-vous de bilan reliés */
  reviews: string[]
}
/** Fin la plus proche d'abord ; sans date en dernier. */
export function splitAccompaniments(list: Accompaniment[]): { current: Accompaniment[]; ended: Accompaniment[] } {
  const sorted = [...list].sort((a, b) => (a.end_date ?? '9999').localeCompare(b.end_date ?? '9999') || a.subject.localeCompare(b.subject, 'fr'))
  return { current: sorted.filter((a) => !a.ended), ended: sorted.filter((a) => a.ended).reverse() }
}
/** Changer la durée recale la fin, sauf si elle a été choisie à la main. */
export function changePeriod(a: Accompaniment, months: number, today = new Date()): Partial<Accompaniment> {
  return !a.end_date || a.end_date === extendDate(null, a.months, today) ? { months, end_date: extendDate(null, months, today) } : { months }
}

export const PERIODS = [
  { months: 1, label: 'Au mois', extend: 'd’un mois' },
  { months: 3, label: 'Au trimestre', extend: 'd’un trimestre' },
  { months: 6, label: 'Au semestre', extend: 'de 6 mois' },
  { months: 12, label: 'À l’année', extend: 'd’un an' },
]
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }

/** Ajoute des mois à une date « 2026-12-31 » ; une fin de mois reste une fin de mois. Sans date : à partir d'aujourd'hui. */
export function extendDate(from: string | null, months: number, today = new Date()): string {
  const d = from ? parse(from) : today
  const lastDay = (y: number, m: number) => new Date(y, m + 1, 0).getDate()
  const isLast = d.getDate() === lastDay(d.getFullYear(), d.getMonth())
  const t = new Date(d.getFullYear(), d.getMonth() + months, 1)
  const max = lastDay(t.getFullYear(), t.getMonth())
  t.setDate(isLast ? max : Math.min(d.getDate(), max))
  return iso(t)
}

/** « dans 12 jours », « demain », « depuis 3 jours »… */
export function remaining(due: string, now = new Date()): { days: number; label: string } {
  const days = Math.round((parse(due).getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) / 86400_000)
  const label = days === 0 ? 'aujourd’hui' : days === 1 ? 'demain' : days > 0 ? `dans ${days} jours` : `depuis ${-days} jour${days < -1 ? 's' : ''}`
  return { days, label }
}
/** Date proposée pour le bilan : un mois avant la fin (une semaine pour un accompagnement au mois), en semaine et jamais passée. */
export function reviewDate(due: string, months: number, now = new Date()): string {
  const d = parse(months === 1 ? due : extendDate(due, -1))
  if (months === 1) d.setDate(d.getDate() - 7)
  while (d.getDay() % 6 === 0) d.setDate(d.getDate() - 1)
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  while (tomorrow.getDay() % 6 === 0) tomorrow.setDate(tomorrow.getDate() + 1)
  return iso(d < tomorrow ? tomorrow : d)
}

/** Bilan de la période en cours : à venir, ou passé de peu avant la fin. Ceux des périodes précédentes sont ignorés. */
export function currentReview(dates: string[], due: string | null, now = new Date()): string | null {
  const last = [...dates].sort().pop()
  if (!last) return null
  const from = due ? parse(due) : now
  if (due) from.setDate(from.getDate() - 45)
  return last >= iso(now) || (!!due && last >= iso(from)) ? last : null
}
export const longDate = (due: string) => new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long' }).format(parse(due))
