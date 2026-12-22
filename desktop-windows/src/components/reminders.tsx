'use client'
// Rappels de pause et de chrono : réglages + vérification. Fichier identique sur le site et dans l'app (comme reminders.css).
import { useEffect, useRef, useState } from 'react'
import { checkReminders, DEFAULT_WORK, freshMemory, loadReminders, REMINDER_TEXT, REMINDERS_CHANGED, saveReminders, type ReminderSettings, type WorkPrefs } from '../lib/reminders'
import './reminders.css'

type Notify = (title: string, body: string) => void | Promise<void>

/** Vérifie toutes les 30 s ; runningSince = début du chrono en cours (ms), ou null ; work = heures de travail des Paramètres. */
export function useReminders(runningSince: number | null, notify: Notify, work: WorkPrefs | null, opts: { paused?: boolean; confirmIdle?: () => Promise<boolean> } = {}) {
  const since = useRef(runningSince); since.current = runningSince
  const extra = useRef(opts); extra.current = opts
  const hours = useRef(work); hours.current = work
  const send = useRef(notify); send.current = notify
  useEffect(() => {
    let mem = freshMemory()
    const tick = () => {
      const s = loadReminders()
      const r = checkReminders(s, hours.current ?? DEFAULT_WORK, Date.now(), since.current, mem)
      mem = r.mem
      if (r.notify === 'pause') { const x = REMINDER_TEXT.pause(s.pauseMinutes); void send.current(x.title, x.body) }
      if (r.notify === 'idle' && !extra.current.paused) {
        // Revérifie au dernier moment : un chrono lancé à l'instant (ou ailleurs) ne doit pas déclencher le rappel
        const confirm = extra.current.confirmIdle
        void (confirm ? confirm() : Promise.resolve(true)).then((idle) => {
          if (idle && since.current === null) { const x = REMINDER_TEXT.idle(); void send.current(x.title, x.body) }
        }, () => undefined)
      }
    }
    tick()
    const t = setInterval(tick, 30_000)
    return () => clearInterval(t)
  }, [])
}

const PAUSES = [30, 45, 60, 90, 120]
const IDLES = [5, 10, 15, 30, 60]

/** Réglages des rappels (Paramètres). test : envoie une notification d'essai (et demande l'autorisation). */
export function ReminderSettingsForm({ test, warning }: { test: Notify; warning?: string | null }) {
  const [s, setS] = useState<ReminderSettings>(loadReminders)
  useEffect(() => { const f = () => setS(loadReminders()); window.addEventListener(REMINDERS_CHANGED, f); return () => window.removeEventListener(REMINDERS_CHANGED, f) }, [])
  const set = (patch: Partial<ReminderSettings>) => { const next = { ...s, ...patch }; setS(next); saveReminders(next) }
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
        <span><b>Rappel de chrono</b><small>Pendant tes heures de travail (réglées plus haut, hors pause), quand aucun chrono ne tourne depuis</small></span>
        <select value={s.idleMinutes} disabled={!s.idle} onChange={(e) => set({ idleMinutes: Number(e.target.value) })}>
          {IDLES.map((m) => <option key={m} value={m}>{m} min</option>)}
        </select>
      </label>
      <div className="reminders-test">
        <button type="button" onClick={() => void test('Notifications activées ✅', s.pause && s.idle ? 'Tu recevras tes rappels de pause et de chrono ici.' : s.pause ? 'Tu recevras tes rappels de pause ici.' : s.idle ? 'Tu recevras tes rappels de chrono ici.' : 'Les rappels sont désactivés : coche-en un pour en recevoir.')}>Tester la notification</button>
        <small>Réglages propres à cet appareil.</small>
      </div>
      {warning && <small className="reminders-warning">{warning}</small>}
    </div>
  )
}
