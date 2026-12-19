import { useTimer } from '../lib/timer'
import { notify } from './Assistant'
import { useReminders } from './reminders'

/** Rappels de pause et de chrono (voir Paramètres). */
export default function ReminderWatch() {
  const { active } = useTimer()
  useReminders(active ? Date.parse(active.started_at) : null, notify)
  return null
}
