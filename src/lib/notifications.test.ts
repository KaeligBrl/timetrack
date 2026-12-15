import { describe, expect, it } from 'vitest'
import { ago, emptyState, loadNotifications, isUnread, unreadCount, visibleItems, type NotifItem } from './notifications'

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
  it('mes commentaires traités par un autre deviennent des notifications « resolved »', async () => {
    const tables: Record<string, unknown[]> = {
      branch_assignments: [], profiles: [{ id: 'u2', first_name: 'Léa' }],
    }
    let call = 0
    const chain = (rows: unknown[]) => {
      const q: Record<string, unknown> = {}
      for (const m of ['select', 'eq', 'or', 'neq', 'not', 'gt', 'in', 'order', 'limit']) q[m] = () => q
      q.then = (r: (v: { data: unknown[] }) => unknown) => r({ data: rows })
      return q
    }
    const db = { from: (t: string) => {
      if (t !== 'branch_comments') return chain(tables[t] ?? [])
      call++
      if (call === 1) return chain([])   // mes commentaires (projets suivis)
      if (call === 2) return chain([])   // commentaires des autres
      return chain([{ id: 'c1', branch_id: 'b1', body: 'À corriger', resolved_at: '2026-12-15T09:00:00Z', resolved_by: 'u2', branches: { name: 'Site' } }])
    } }
    const items = await loadNotifications(db, 'me')
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ id: 'c1', kind: 'resolved', author: 'Léa', author_id: 'u2', created_at: '2026-12-15T09:00:00Z' })
  })
  it('temps alloué : mêlé aux commentaires, et ignoré si la base ne répond pas', async () => {
    const q: Record<string, unknown> = { then: (r: (v: unknown) => unknown) => r({ data: [] }) }
    for (const m of ['select', 'eq', 'or', 'neq', 'not', 'gt', 'in', 'order', 'limit']) q[m] = () => q
    const row = { id: 'a1', created_at: '2026-12-15T09:00:00Z', threshold: 100, logged_seconds: 37800, allocated_seconds: 36000, monthly: false, branch_id: 'b', branch_name: 'Site', project_id: 'p', project_slug: 'client', project_name: 'Client' }
    const items = await loadNotifications({ from: () => q, rpc: async (fn: string) => ({ data: fn === 'get_budget_alerts' ? [row] : [{ ...row, id: 'r1', created_at: '2026-01-01T08:00:00Z', due_date: '2026-01-31' }] }) }, 'me')
    expect(items[0]).toMatchObject({ kind: 'alert', title: 'Temps alloué atteint', body: '10,5 h passées sur 10 h (105 %)' })
    expect(items[1]).toMatchObject({ id: 'r1', kind: 'alert', icon: '🔁' })
    expect(await loadNotifications({ from: () => q, rpc: async () => ({ data: null, error: {} }) }, 'me')).toEqual([])
  })
})
