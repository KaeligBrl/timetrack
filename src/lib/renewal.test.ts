import { describe, expect, it } from 'vitest'
import { changePeriod, currentReview, extendDate, remaining, reviewDate, splitAccompaniments, type Accompaniment } from './renewal'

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
  it('tableau : fin la plus proche d’abord, et durée qui recale la fin automatique', () => {
    const a = (id: string, end_date: string | null, ended = false) => ({ id, client: null, subject: id, months: 3, end_date, notes: null, ended, member_ids: [], reviews: [] }) as Accompaniment
    const s = splitAccompaniments([a('x', null), a('y', '2027-05-01'), a('z', '2027-01-01'), a('w', '2026-01-01', true)])
    expect(s.current.map((r) => r.id)).toEqual(['z', 'y', 'x']); expect(s.ended.map((r) => r.id)).toEqual(['w'])
    const now = new Date(2026, 11, 15)
    expect(changePeriod(a('x', '2027-03-15'), 12, now)).toEqual({ months: 12, end_date: '2027-12-15' })
    expect(changePeriod(a('x', '2027-04-02'), 12, now)).toEqual({ months: 12 })
  })
  it('temps restant', () => {
    const now = new Date(2026, 11, 15, 18)
    expect(remaining('2026-12-27', now)).toEqual({ days: 12, label: 'dans 12 jours' })
    expect(remaining('2026-12-16', now).label).toBe('demain')
    expect(remaining('2026-12-14', now).label).toBe('depuis 1 jour')
  })
})
