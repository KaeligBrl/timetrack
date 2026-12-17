// To Do — rendez-vous et devis : logique pure partagée (copie identique dans desktop-windows/src/lib/todo.ts).

export interface Appointment {
  id: string
  date: string
  time: string | null
  client: string | null
  place: string | null
  subject: string
  notes: string | null
  member_ids: string[]
  /** Gardé dans « À venir » même si la date est passée. */
  keep_upcoming?: boolean
  /** Se répète le même jour toutes les N semaines ; null = une seule fois. */
  repeat_weeks?: number | null
  /** Répétition en pause (vacances…). */
  paused?: boolean
}

export type QuoteStatus = 'pending' | 'accepted' | 'refused'
export interface Quote {
  id: string
  name: string
  client: string | null
  status: QuoteStatus
  sent_on: string | null
  decided_on: string | null
  notes: string | null
  created_at: string
}

export const QUOTE_STATUSES: { key: QuoteStatus; label: string; color: string }[] = [
  { key: 'pending', label: 'En attente', color: '#94a3b8' },
  { key: 'accepted', label: 'Accepté', color: '#16a34a' },
  { key: 'refused', label: 'Refusé', color: '#dc2626' },
]

/** Lieux proposés (comme dans le Sheet) ; texte libre accepté. */
/** Lieu configurable (Réglages To Do) ; le rendez-vous stocke le texte « emoji nom ». */
export interface PlaceOpt { id: string; emoji: string; label: string; position: number }
export const DEFAULT_PLACES: PlaceOpt[] = [
  { id: 'd1', emoji: '☎️', label: 'Visio / téléphone', position: 1 },
  { id: 'd2', emoji: '🅷', label: 'Chez nous', position: 2 },
  { id: 'd3', emoji: '🅰', label: 'Chez le client', position: 3 },
]
export const placeText = (p: Pick<PlaceOpt, 'emoji' | 'label'>) => [p.emoji?.trim(), p.label.trim()].filter(Boolean).join(' ')
export const PLACE_SUGGESTIONS = DEFAULT_PLACES.map(placeText)
/** Emoji proposés en un clic dans les réglages. */
export const PLACE_EMOJIS = ['📍', '🏢', '🏠', '☎️', '💻', '📞', '🚗', '☕️', '🍽️', '🤝', '🏗️', '🎥', '🅷', '🅰']

/** Heure « HH:MM » (Postgres renvoie « HH:MM:SS »). */
export const hhmm = (t: string | null) => (t ? t.slice(0, 5) : '')

/** Date affichée : pour un rendez-vous répété, la prochaine (aujourd'hui inclus). */
export function nextDate(a: Pick<Appointment, 'date' | 'repeat_weeks'>, today: string): string {
  if (!a.repeat_weeks || a.date >= today) return a.date
  const step = a.repeat_weeks * 7, from = Date.parse(a.date), days = (Date.parse(today) - from) / 86_400_000
  return new Date(from + Math.ceil(days / step) * step * 86_400_000).toISOString().slice(0, 10)
}
/** Saute une fois : la date d'après dans la série. */
export const skipDate = (a: Pick<Appointment, 'date' | 'repeat_weeks'>): string =>
  new Date(Date.parse(a.date) + (a.repeat_weeks ?? 0) * 7 * 86_400_000).toISOString().slice(0, 10)
/** Choix de répétition, avec le jour de la date : « Chaque jeudi ». */
export function repeatOptions(date: string): { value: number; label: string }[] {
  const day = new Date(date).toLocaleDateString('fr-FR', { weekday: 'long', timeZone: 'UTC' })
  return [{ value: 1, label: `Chaque ${day}` }, { value: 2, label: `Un ${day} sur deux` }]
}

/** Rendez-vous à venir (aujourd'hui inclus) triés du plus proche, ceux en pause à la fin, puis passés du plus récent. */
export function splitAppointments(list: Appointment[], today: string): { upcoming: Appointment[]; past: Appointment[] } {
  const key = (a: Appointment) => `${a.date} ${hhmm(a.time) || '99:99'}`
  const sorted = list.map((a) => ({ ...a, date: nextDate(a, today) })).sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0))
  const up = (a: Appointment) => a.date >= today || !!a.keep_upcoming
  return { upcoming: [...sorted.filter((a) => up(a) && !a.paused), ...sorted.filter((a) => up(a) && a.paused)], past: sorted.filter((a) => !up(a)).reverse() }
}

/** Devis en attente d'abord, puis les plus récents. */
export function sortQuotes(list: Quote[]): Quote[] {
  const rank = (q: Quote) => (q.status === 'pending' ? 0 : 1)
  return [...list].sort((a, b) => rank(a) - rank(b) || (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0))
}

export function quoteStats(list: Quote[]): Record<QuoteStatus, number> {
  const r: Record<QuoteStatus, number> = { pending: 0, accepted: 0, refused: 0 }
  for (const q of list) r[q.status]++
  return r
}

// ── Tri par colonne (devis, rendez-vous) ────────────────────────────────────
export type ColSort<K extends string> = { key: K; dir: 'asc' | 'desc' } | null

/** Clic sur un en-tête : croissant → décroissant → tri par défaut. */
export function nextColSort<K extends string>(cur: ColSort<K>, key: K): ColSort<K> {
  if (!cur || cur.key !== key) return { key, dir: 'asc' }
  return cur.dir === 'asc' ? { key, dir: 'desc' } : null
}

/** Trie selon la valeur donnée par `get` ; vides toujours en dernier, égalités dans l'ordre actuel. */
export function sortRowsBy<T, K extends string>(rows: T[], sort: ColSort<K>, get: (row: T, key: K) => string | number | null | undefined): T[] {
  if (!sort) return rows
  const sign = sort.dir === 'asc' ? 1 : -1
  return rows.map((r, i) => {
    const v = get(r, sort.key)
    return { r, i, v: v === '' || v === undefined ? null : typeof v === 'string' ? v.toLowerCase() : v }
  }).sort((a, b) => {
    if (a.v === null || b.v === null) return a.v === b.v ? a.i - b.i : a.v === null ? 1 : -1
    if (a.v === b.v) return a.i - b.i
    const c = typeof a.v === 'number' && typeof b.v === 'number' ? a.v - b.v : String(a.v).localeCompare(String(b.v), 'fr')
    return c * sign
  }).map((x) => x.r)
}
