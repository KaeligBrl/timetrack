import { useEffect, useState } from 'react'
import * as api from '../lib/api'
import type { WorkPrefs } from '../lib/reminders'
import { useTimer } from '../lib/timer'
import { notify } from './Assistant'
import { useReminders } from './reminders'

/** Rappels de pause et de chrono (voir Paramètres) ; heures de travail = préférences du compte. */
export default function ReminderWatch() {
  const { active, paused } = useTimer()
  const [work, setWork] = useState<WorkPrefs | null>(null)
  useEffect(() => {
    const load = () => { api.getPreferences().then(setWork).catch(() => undefined) }
    load()
    const t = setInterval(load, 10 * 60_000)
    window.addEventListener('focus', load)
    return () => { clearInterval(t); window.removeEventListener('focus', load) }
  }, [])
  useReminders(active ? Date.parse(active.started_at) : null, notify, work, {
    paused: !!paused, // chrono en pause : pas de rappel « aucun chrono »
    confirmIdle: async () => (await api.getActiveTimer()) === null,
  })
  return null
}
