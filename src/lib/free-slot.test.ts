import { expect, it } from 'vitest'
import { freeSlotStart } from './free-slot'

const d = (h: number, m = 0) => new Date(2026, 11, 18, h, m).toISOString()
const day = new Date(2026, 11, 18)
const hm = (x: Date) => `${x.getHours()}:${String(x.getMinutes()).padStart(2, '0')}`

it('place à 9 h si la journée est vide', () => expect(hm(freeSlotStart(day, 3600, []))).toBe('9:00'))
it('enchaîne les ajouts manuels du même jour', () => {
  expect(hm(freeSlotStart(day, 1800, [{ started_at: d(9), ended_at: d(10) }]))).toBe('10:00')
  expect(hm(freeSlotStart(day, 3600, [{ started_at: d(9), ended_at: d(10) }, { started_at: d(10), ended_at: d(10, 30) }, { started_at: d(11), ended_at: d(12) }]))).toBe('12:00')
})
it('glisse dans un trou assez grand', () => expect(hm(freeSlotStart(day, 1800, [{ started_at: d(9), ended_at: d(10) }, { started_at: d(10, 30), ended_at: d(12) }]))).toBe('10:00'))
it('chrono en cours : place avant', () => expect(hm(freeSlotStart(day, 3600, [{ started_at: d(9, 30), ended_at: null }]))).toBe('0:00'))
