import { describe, it, expect } from 'vitest'
import { sortTasks, filterTasks, isOverdue, clientNames, openByClient, type Task } from './tasks'

let n = 0
const t = (o: Partial<Task> = {}): Task => ({
  id: o.id ?? `t${n++}`, client: null, subject: 'S', status: 'todo', priority: 2,
  due_date: null, notes: null, created_at: '2026-12-01T00:00:00Z', completed_at: null, member_ids: [], ...o,
})

describe('tasks', () => {
  it('trie par prio puis dead line, vides en dernier', () => {
    const r = sortTasks([t({ id: 'a', priority: 2, due_date: null }), t({ id: 'b', priority: 1, due_date: '2026-12-20' }), t({ id: 'c', priority: 2, due_date: '2026-12-10' })])
    expect(r.map((x) => x.id)).toEqual(['b', 'c', 'a'])
  })
  it('à prio et date égales, la plus récente d’abord', () => {
    const r = sortTasks([t({ id: 'old', created_at: '2026-01-01T00:00:00Z' }), t({ id: 'new', created_at: '2026-06-01T00:00:00Z' })])
    expect(r.map((x) => x.id)).toEqual(['new', 'old'])
  })
  it('masque les terminées par défaut', () => {
    expect(filterTasks([t({ status: 'done' }), t({ id: 'x' })], {}).map((x) => x.id)).toEqual(['x'])
  })
  it('montre les terminées si demandé', () => {
    expect(filterTasks([t({ id: 'd', status: 'done' })], { showDone: true }).map((x) => x.id)).toEqual(['d'])
  })
  it('« Mes tâches » exclut les tâches sans membre', () => {
    expect(filterTasks([t({ id: 'a', member_ids: [] }), t({ id: 'b', member_ids: ['me'] })], { memberId: 'me' }).map((x) => x.id)).toEqual(['b'])
  })
  it('filtre par client et par état', () => {
    const list = [t({ id: 'a', client: 'c1', status: 'waiting' }), t({ id: 'b', client: 'c1' }), t({ id: 'c', client: 'c2', status: 'waiting' })]
    expect(filterTasks(list, { client: 'c1', status: 'waiting' }).map((x) => x.id)).toEqual(['a'])
  })
  it('en retard seulement si non terminée', () => {
    expect(isOverdue(t({ due_date: '2026-12-01' }), '2026-12-09')).toBe(true)
    expect(isOverdue(t({ due_date: '2026-12-01', status: 'done' }), '2026-12-09')).toBe(false)
    expect(isOverdue(t({ due_date: null }), '2026-12-09')).toBe(false)
  })
  it('liste les clients sans doublon de casse', () => {
    expect(clientNames([t({ client: 'Néoia' }), t({ client: 'néoia' }), t({ client: 'CRT' }), t({ client: null })])).toEqual(['CRT', 'Néoia'])
  })
  it('compte les tâches ouvertes par client', () => {
    expect(openByClient([t({ client: 'A' }), t({ client: 'a' }), t({ client: 'A', status: 'done' })])).toEqual([{ name: 'A', open: 2 }])
  })
  it('filtre client insensible à la casse', () => {
    expect(filterTasks([t({ id: 'x', client: 'Néoia' })], { client: 'néoia' }).map((x) => x.id)).toEqual(['x'])
  })
})
