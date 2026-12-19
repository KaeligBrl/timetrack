'use client'
// Rappels de pause et de chrono : réglages + vérification. Fichier identique sur le site et dans l'app (comme reminders.css).
import { useEffect, useRef, useState } from 'react'
import { checkReminders, freshMemory, loadReminders, REMINDER_TEXT, REMINDERS_CHANGED, saveReminders, type ReminderSettings } from '../lib/reminders'
import './reminders.css'

type Notify = (title: string, body: string) => void | Promise<void>

/** Vérifie toutes les 30 s ; runningSince = début du chrono en cours (ms), ou null. */
export function useReminders(runningSince: number | null, notify: Notify) {
  const since = useRef(runningSince); since.current = runningSince
  const send = useRef(notify); send.current = notify
  useEffect(() => {
    let mem = freshMemory()
    const tick = () => {
      const s = loadReminders()
      const r = checkReminders(s, Date.now(), since.current, mem)
      mem = r.mem
      if (r.notify === 'pause') { const x = REMINDER_TEXT.pause(s.pauseMinutes); void send.current(x.title, x.body) }
      if (r.notify === 'idle') { const x = REMINDER_TEXT.idle(); void send.current(x.title, x.body) }
    }
    tick()
    const t = setInterval(tick, 30_000)
    return () => clearInterval(t)
  }, [])
}

const DAYS = [[1, 'L'], [2, 'M'], [3, 'M'], [4, 'J'], [5, 'V'], [6, 'S'], [0, 'D']] as const
const PAUSES = [30, 45, 60, 90, 120]
const IDLES = [5, 10, 15, 30, 60]

/** Réglages des rappels (Paramètres). test : envoie une notification d'essai (et demande l'autorisation). */
export function ReminderSettingsForm({ test, warning }: { test: Notify; warning?: string | null }) {
  const [s, setS] = useState<ReminderSettings>(loadReminders)
  useEffect(() => { const f = () => setS(loadReminders()); window.addEventListener(REMINDERS_CHANGED, f); return () => window.removeEventListener(REMINDERS_CHANGED, f) }, [])
  const set = (patch: Partial<ReminderSettings>) => { const next = { ...s, ...patch }; setS(next); saveReminders(next) }
  const time = (k: 'start' | 'end' | 'lunchStart' | 'lunchEnd') => <input type="time" value={s[k]} onChange={(e) => set({ [k]: e.target.value })} />
  return (
    <div className="reminders">
      <label className="reminders-row">
        <input type="checkbox" checked={s.pause} onChange={(e) => set({ pause: e.target.checked })} />
        <span><b>Rappel de pause</b><small>Quand ton chrono tourne sans interruption depuis</small></span>
        <select value={s.pauseMinutes} disabled={!s.pause} onChange={(e) => set({ pauseMinutes: Number(e.target.value) })}>
          {PAUSES.map((m) => <option key={m} value={m}>{m >= 60 ? `${m / 60} h`.replace('.5 h', ' h 30') : `${m} min`}</option>)}
        </select>
      </label>
      <label className="reminders-row">
        <input type="checkbox" checked={s.idle} onChange={(e) => set({ idle: e.target.checked })} />
        <span><b>Rappel de chrono</b><small>Pendant tes heures de travail, quand aucun chrono ne tourne depuis</small></span>
        <select value={s.idleMinutes} disabled={!s.idle} onChange={(e) => set({ idleMinutes: Number(e.target.value) })}>
          {IDLES.map((m) => <option key={m} value={m}>{m} min</option>)}
        </select>
      </label>
      <div className="reminders-hours" aria-disabled={!s.idle}>
        <span className="reminders-pair">Heures de travail {time('start')} à {time('end')}</span>
        <span className="reminders-pair">Déjeuner {time('lunchStart')} à {time('lunchEnd')}</span>
      </div>
      <div className="reminders-days" aria-disabled={!s.idle}>
        <span>Jours</span>
        {DAYS.map(([d, l], i) => <button key={i} type="button" aria-pressed={s.days.includes(d)} onClick={() => set({ days: s.days.includes(d) ? s.days.filter((x) => x !== d) : [...s.days, d] })}>{l}</button>)}
      </div>
      <div className="reminders-test">
        <button type="button" onClick={() => void test('Notifications activées ✅', 'Tu recevras tes rappels de pause et de chrono ici.')}>Tester la notification</button>
        <small>Réglages propres à cet appareil.</small>
      </div>
      {warning && <small className="reminders-warning">{warning}</small>}
    </div>
  )
}
