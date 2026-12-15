import { describe, expect, it } from 'vitest'
import { currentReview, extendDate, remaining, reviewDate } from './renewal'

describe('fin d’accompagnement', () => {
  it('prolonge depuis la date de fin, fins de mois comprises', () => {
    expect(extendDate('2026-12-15', 3)).toBe('2027-03-15')
    expect(extendDate('2027-01-31', 1)).toBe('2027-02-28')
    expect(extendDate('2027-02-28', 1)).toBe('2027-03-31')
    expect(extendDate('2027-01-30', 1)).toBe('2027-02-28')
    expect(extendDate('2026-12-31', 12)).toBe('2027-12-31')
    expect(extendDate(null, 6, new Date(2026, 11, 15))).toBe('2027-06-15')
  })
  it('bilan : un mois avant, en semaine, jamais dans le passé', () => {
    const now = new Date(2026, 11, 15) // mardi
    expect(reviewDate('2027-06-30', 3, now)).toBe('2027-05-31')
    expect(reviewDate('2027-07-10', 12, now)).toBe('2027-06-10')
    expect(reviewDate('2027-06-05', 6, now)).toBe('2027-05-05')
    expect(reviewDate('2027-02-02', 3, now)).toBe('2027-01-01')
    expect(reviewDate('2027-03-06', 3, now)).toBe('2027-02-05') // samedi → vendredi
    expect(reviewDate('2026-12-20', 3, now)).toBe('2026-12-16')
    expect(reviewDate('2027-01-15', 1, now)).toBe('2027-01-08')
  })
  it('bilan : celui d’avant la prolongation ne compte plus', () => {
    const now = new Date(2026, 11, 15)
    expect(currentReview([], '2027-01-10', now)).toBeNull()
    expect(currentReview(['2026-12-10'], '2027-01-10', now)).toBe('2026-12-10')
    expect(currentReview(['2026-12-10'], '2027-04-10', now)).toBeNull()
    expect(currentReview(['2026-12-10', '2027-03-10'], '2027-04-10', now)).toBe('2027-03-10')
  })
  it('temps restant', () => {
    const now = new Date(2026, 11, 15, 18)
    expect(remaining('2026-12-27', now)).toEqual({ days: 12, label: 'dans 12 jours' })
    expect(remaining('2026-12-16', now).label).toBe('demain')
    expect(remaining('2026-12-14', now).label).toBe('depuis 1 jour')
  })
})
