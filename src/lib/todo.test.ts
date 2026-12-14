import { describe, it, expect } from 'vitest'
import { placeText, splitAppointments, sortQuotes, quoteStats, hhmm, sortRowsBy, nextColSort, type Appointment, type Quote } from './todo'

const a = (o: Partial<Appointment>): Appointment => ({ id: 'x', date: '2026-12-10', time: null, client: null, place: null, subject: 'R', notes: null, member_ids: [], ...o })
const q = (o: Partial<Quote>): Quote => ({ id: 'x', name: 'D', client: null, status: 'pending', sent_on: null, decided_on: null, notes: null, created_at: '2026-12-01T00:00:00Z', ...o })

describe('todo', () => {
  it('sépare rdv à venir et passés', () => {
    const r = splitAppointments([a({ id: 'p', date: '2026-12-01' }), a({ id: 'l', date: '2026-12-12', time: '07:00:00' }), a({ id: 't', date: '2026-12-10', time: '14:30:00' }), a({ id: 's', date: '2026-12-10', time: '09:00:00' })], '2026-12-10')
    expect(r.upcoming.map((x) => x.id)).toEqual(['s', 't', 'l'])
    expect(r.past.map((x) => x.id)).toEqual(['p'])
  })
  it('rdv sans heure après ceux avec heure le même jour', () => {
    expect(splitAppointments([a({ id: 'n' }), a({ id: 'h', time: '18:00' })], '2026-12-01').upcoming.map((x) => x.id)).toEqual(['h', 'n'])
  })
  it('devis en attente d’abord puis récents', () => {
    const r = sortQuotes([q({ id: 'old', status: 'accepted', created_at: '2026-01-01' }), q({ id: 'new', status: 'refused', created_at: '2026-06-01' }), q({ id: 'p', created_at: '2025-01-01' })])
    expect(r.map((x) => x.id)).toEqual(['p', 'new', 'old'])
  })
  it('compte les devis par statut', () => {
    expect(quoteStats([q({}), q({ status: 'accepted' }), q({ status: 'accepted' })])).toEqual({ pending: 1, accepted: 2, refused: 0 })
  })
  it('heure courte', () => { expect(hhmm('07:00:00')).toBe('07:00'); expect(hhmm(null)).toBe('') })
  it('tri générique : dates, vides en dernier, inversion', () => {
    const rows = [q({ id: 'a', sent_on: '2026-12-05' }), q({ id: 'n', sent_on: null }), q({ id: 'b', sent_on: '2026-11-01' })]
    const get = (r: Quote, k: 'sent_on') => r[k]
    expect(sortRowsBy(rows, { key: 'sent_on', dir: 'asc' }, get).map((x) => x.id)).toEqual(['b', 'a', 'n'])
    expect(sortRowsBy(rows, { key: 'sent_on', dir: 'desc' }, get).map((x) => x.id)).toEqual(['a', 'b', 'n'])
    expect(nextColSort<'x'>({ key: 'x', dir: 'desc' }, 'x')).toBeNull()
  })
  it('un rendez-vous passé gardé « à venir » reste dans À venir', () => {
    const list = [{ id: 'p', date: '2026-12-01', time: null, client: null, place: null, subject: 's', notes: null, member_ids: [], keep_upcoming: true },
      { id: 'q', date: '2026-12-02', time: null, client: null, place: null, subject: 's', notes: null, member_ids: [] }]
    const r = splitAppointments(list, '2026-12-14')
    expect(r.upcoming.map((x) => x.id)).toEqual(['p'])
    expect(r.past.map((x) => x.id)).toEqual(['q'])
  })
  it('placeText : emoji + nom, sans emoji = nom seul', () => {
    expect(placeText({ emoji: '🏢', label: ' Bureau ' })).toBe('🏢 Bureau')
    expect(placeText({ emoji: '', label: 'Bureau' })).toBe('Bureau')
  })
})
