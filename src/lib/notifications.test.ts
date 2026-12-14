import { describe, expect, it } from 'vitest'
import { ago, emptyState, isUnread, unreadCount, visibleItems, type NotifItem } from './notifications'

const n = (id: string, created_at: string) => ({ id, created_at } as NotifItem)
describe('notifications', () => {
  const a = n('a', '2026-12-14T10:00:00Z'), b = n('b', '2026-12-14T12:00:00Z'), c = n('c', '2026-12-14T13:00:00Z')
  it('non lues : après « tout lu » et pas marquées une à une', () => {
    const st = { ...emptyState(), readAt: '2026-12-14T11:00:00Z', read: new Set(['c']) }
    expect(unreadCount([a, b, c], st)).toBe(1)
    expect(isUnread(b, st)).toBe(true)
  })
  it('supprimées : une à une ou « tout supprimer »', () => {
    const st = { ...emptyState(), clearedAt: '2026-12-14T11:00:00Z', dismissed: new Set(['c']) }
    expect(visibleItems([a, b, c], st).map((x) => x.id)).toEqual(['b'])
    expect(unreadCount([a, b, c], st)).toBe(1)
  })
  it('ago en français', () => {
    const now = new Date('2026-12-14T12:00:00Z').getTime()
    expect(ago('2026-12-14T11:59:30Z', now)).toBe('à l’instant')
    expect(ago('2026-12-14T11:30:00Z', now)).toBe('il y a 30 min')
    expect(ago('2026-12-13T10:00:00Z', now)).toBe('hier')
  })
})
