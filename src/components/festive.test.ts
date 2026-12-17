import { describe, expect, it, vi } from 'vitest'
vi.mock('./festive.css', () => ({}))
import { festiveYear } from './festive'

describe('année fêtée', () => {
  it('celle qui arrive en fin d’année, sinon l’année en cours', () => {
    expect(festiveYear(new Date(2026, 11, 17))).toBe(2027)
    expect(festiveYear(new Date(2026, 11, 31, 23, 59))).toBe(2027)
    expect(festiveYear(new Date(2027, 0, 1))).toBe(2027)
    expect(festiveYear(new Date(2027, 5, 1))).toBe(2027)
    expect(festiveYear(new Date(2027, 10, 1))).toBe(2028)
  })
})
