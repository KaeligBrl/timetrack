// Rappels de pause et de chrono. Fichier identique sur le site et dans l'app.
// Réglages gardés sur l'appareil (localStorage) : chacun règle son ordinateur.

export interface ReminderSettings {
  pause: boolean
  pauseMinutes: number // chrono lancé depuis… → « Fais une pause »
  idle: boolean
  idleMinutes: number // aucun chrono depuis… → « Pense à lancer ton chrono »
}

/** Heures de travail des Paramètres (préférences du compte). */
export interface WorkPrefs { week_start: string; week_end: string; day_start: string; day_end: string; pause_start?: string | null; pause_end?: string | null }
export const DEFAULT_WORK: WorkPrefs = { week_start: 'monday', week_end: 'friday', day_start: '08:30', day_end: '17:00', pause_start: null, pause_end: null }
const DAY_IDX: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 }
const isWorkDay = (w: WorkPrefs, d: number) => {
  const s = DAY_IDX[w.week_start] ?? 1, e = DAY_IDX[w.week_end] ?? 5
  return s <= e ? d >= s && d <= e : d >= s || d <= e
}

export const DEFAULT_REMINDERS: ReminderSettings = {
  pause: true, pauseMinutes: 90, idle: true, idleMinutes: 15,
}

const KEY = 'shebapp-reminders'
export const REMINDERS_CHANGED = 'shebapp-reminders'

export function loadReminders(): ReminderSettings {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? { ...DEFAULT_REMINDERS, ...JSON.parse(raw) } : DEFAULT_REMINDERS
  } catch { return DEFAULT_REMINDERS }
}

export function saveReminders(s: ReminderSettings) {
  try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* stockage bloqué */ }
  window.dispatchEvent(new Event(REMINDERS_CHANGED))
}

const at = (hhmm: string | null | undefined, ref: number) => {
  if (!hhmm) return null
  const [h, m] = hhmm.split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null
  const d = new Date(ref); d.setHours(h, m, 0, 0); return d.getTime()
}

/** Ce qu'on mémorise entre deux vérifications. */
export interface ReminderMemory { lastPause: number; lastIdle: number; stoppedAt: number; wasRunning: boolean }
export const freshMemory = (): ReminderMemory => ({ lastPause: 0, lastIdle: 0, stoppedAt: 0, wasRunning: false })

/**
 * Une vérification (toutes les 30 s environ). runningSince : début du chrono en cours, null s'il n'y en a pas.
 * Renvoie le rappel à afficher (ou null) et la mémoire mise à jour.
 */
export function checkReminders(s: ReminderSettings, w: WorkPrefs, now: number, runningSince: number | null, mem: ReminderMemory): { notify: 'pause' | 'idle' | null; mem: ReminderMemory } {
  const m = { ...mem }
  const running = runningSince !== null
  if (m.wasRunning && !running) m.stoppedAt = now
  m.wasRunning = running

  if (running) {
    const from = Math.max(runningSince, m.lastPause)
    if (s.pause && s.pauseMinutes > 0 && now - from >= s.pauseMinutes * 60_000) { m.lastPause = now; return { notify: 'pause', mem: m } }
    return { notify: null, mem: m }
  }

  if (!s.idle || s.idleMinutes <= 0 || !isWorkDay(w, new Date(now).getDay())) return { notify: null, mem: m }
  const start = at(w.day_start, now), end = at(w.day_end, now)
  if (start === null || end === null || now < start || now >= end) return { notify: null, mem: m }
  const ls = at(w.pause_start, now), le = at(w.pause_end, now)
  if (ls !== null && le !== null && now >= ls && now < le) return { notify: null, mem: m }
  // Depuis quand sans chrono ? Début de journée, fin du déjeuner, arrêt du dernier chrono ou dernier rappel.
  const lunchOver = le !== null && now >= le ? le : 0
  const from = Math.max(start, lunchOver, m.stoppedAt, m.lastIdle)
  if (now - from >= s.idleMinutes * 60_000) { m.lastIdle = now; return { notify: 'idle', mem: m } }
  return { notify: null, mem: m }
}

export const REMINDER_TEXT = {
  pause: (min: number) => ({ title: 'Petite pause ? ☕', body: `Ton chrono tourne depuis ${min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60}` : ''}` : `${min} min`}. Lève-toi, bois un verre d’eau, étire-toi.` }),
  idle: () => ({ title: 'Aucun chrono en cours ⏱️', body: 'Pense à lancer ton chrono pour ne pas perdre ton temps de travail.' }),
}
