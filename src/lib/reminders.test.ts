import { expect, it } from 'vitest'
import { checkReminders, DEFAULT_REMINDERS as S, freshMemory, type WorkPrefs } from './reminders'

const W: WorkPrefs = { week_start: 'monday', week_end: 'friday', day_start: '09:00', day_end: '18:00', pause_start: '12:00', pause_end: '13:30' }

const t = (h: number, m = 0) => new Date(2026, 11, 14, h, m).getTime() // lundi 14 décembre 2026
const run = (steps: [number, number | null][], s = S) => {
  let mem = freshMemory(); const out: string[] = []
  for (const [now, since] of steps) { const r = checkReminders(s, W, now, since, mem); mem = r.mem; if (r.notify) out.push(r.notify) }
  return out
}

it('pause après 90 min de chrono, puis de nouveau 90 min plus tard', () => {
  expect(run([[t(10), t(9)], [t(10, 30), t(9)], [t(11), t(9)], [t(12), t(9)], [t(12, 30), t(9)]])).toEqual(['pause', 'pause'])
})
it('pas de pause si désactivée', () => expect(run([[t(11), t(9)]], { ...S, pause: false })).toEqual([]))
it('rappel de chrono 15 min après le début de journée, puis toutes les 15 min', () => {
  expect(run([[t(9, 10), null], [t(9, 15), null], [t(9, 20), null], [t(9, 30), null]])).toEqual(['idle', 'idle'])
})
it('compte à partir de l’arrêt du dernier chrono', () => {
  expect(run([[t(10), t(9)], [t(10, 5), null], [t(10, 15), null], [t(10, 20), null]])).toEqual(['idle'])
})
it('silence le soir, le week-end et au déjeuner', () => {
  expect(run([[t(19), null]])).toEqual([])
  expect(run([[new Date(2026, 11, 19, 11).getTime(), null]])).toEqual([]) // samedi
  expect(run([[t(12, 45), null]])).toEqual([])
  expect(run([[t(13, 40), null], [t(13, 45), null]])).toEqual(['idle']) // 15 min après la fin du déjeuner
})
