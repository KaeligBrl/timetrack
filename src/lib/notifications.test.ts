import { describe, expect, it } from 'vitest'
import { ago, unreadCount, type NotifItem } from './notifications'

const n = (created_at: string) => ({ created_at } as NotifItem)
describe('notifications', () => {
  it('compte les non lues après la date de lecture', () => {
    expect(unreadCount([n('2026-12-14T10:00:00Z'), n('2026-12-14T12:00:00Z')], '2026-12-14T11:00:00Z')).toBe(1)
    expect(unreadCount([n('2026-12-14T10:00:00Z')], null)).toBe(1)
  })
  it('ago en français', () => {
    const now = new Date('2026-12-14T12:00:00Z').getTime()
    expect(ago('2026-12-14T11:59:30Z', now)).toBe('à l’instant')
    expect(ago('2026-12-14T11:30:00Z', now)).toBe('il y a 30 min')
    expect(ago('2026-12-13T10:00:00Z', now)).toBe('hier')
  })
})
