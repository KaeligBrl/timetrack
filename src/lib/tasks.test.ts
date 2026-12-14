import { describe, it, expect } from 'vitest'
import { sortTasks, filterTasks, isOverdue, clientNames, openByClient, chipStyle, nextPrioValue, positionBetween, dropPosition, dropPositionAt, sortByColumn, nextSort, reorderPositions, type Task } from './tasks'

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
  it('les terminées restent visibles, les archivées sont masquées', () => {
    expect(filterTasks([t({ id: 'd', status: 'done' }), t({ id: 'a', status: 'done', archived_at: '2026-12-14T10:00:00Z' }), t({ id: 'x' })], {}).map((x) => x.id)).toEqual(['d', 'x'])
  })
  it('« Archivées » montre uniquement les archivées', () => {
    expect(filterTasks([t({ id: 'a', status: 'done', archived_at: '2026-12-14T10:00:00Z' }), t({ id: 'o' })], { archived: true }).map((x) => x.id)).toEqual(['a'])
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
  it('pastille : couleur invalide → gris', () => {
    expect(chipStyle('#DC2626')).toEqual({ background: '#DC26262e', color: '#DC2626' })
    expect(chipStyle('rouge').color).toBe('#94a3b8')
  })
  it('prochaine prio = max + 1', () => {
    expect(nextPrioValue([{ value: 1, label: 'P1', color: '' }, { value: 3, label: 'P3', color: '' }])).toBe(4)
    expect(nextPrioValue([])).toBe(1)
  })
  it('ordre manuel prioritaire sur la prio', () => {
    const r = sortTasks([t({ id: 'a', priority: 1, position: 2 }), t({ id: 'b', priority: 3, position: 1 })])
    expect(r.map((x) => x.id)).toEqual(['b', 'a'])
  })
  it('position entre deux lignes', () => {
    expect(positionBetween(1, 2)).toBe(1.5)
    expect(positionBetween(null, 1)).toBe(0)
    expect(positionBetween(3, null)).toBe(4)
  })
  it('déposer une ligne avant une autre', () => {
    const list = [t({ id: 'a', position: 1 }), t({ id: 'b', position: 2 }), t({ id: 'c', position: 3 })]
    expect(dropPosition(list, 'c', 'b')).toBe(1.5)
    expect(dropPosition(list, 'c', 'a')).toBe(0)
    expect(dropPosition(list, 'a', 'a')).toBeNull()
  })
  it('déposer avant ou après une ligne', () => {
    const list = [t({ id: 'a', position: 1 }), t({ id: 'b', position: 2 }), t({ id: 'c', position: 3 })]
    expect(dropPositionAt(list, 'a', 'c', true)).toBe(4)
    expect(dropPositionAt(list, 'a', 'b', true)).toBe(2.5)
    expect(dropPositionAt(list, 'c', 'a', false)).toBe(0)
    expect(dropPositionAt(list, 'b', 'b', true)).toBeNull()
  })
  it('tri par colonne, vides en dernier dans les deux sens', () => {
    const list = [t({ id: 'b', client: 'Bravo' }), t({ id: 'n', client: null }), t({ id: 'a', client: 'alpha' })]
    expect(sortByColumn(list, { key: 'client', dir: 'asc' }).map((x) => x.id)).toEqual(['a', 'b', 'n'])
    expect(sortByColumn(list, { key: 'client', dir: 'desc' }).map((x) => x.id)).toEqual(['b', 'a', 'n'])
  })
  it('tri par état selon l’ordre des états et par dead line', () => {
    const list = [t({ id: 'w', status: 'waiting', due_date: '2026-12-01' }), t({ id: 't', status: 'todo', due_date: null }), t({ id: 'd', status: 'done', due_date: '2026-11-01' })]
    expect(sortByColumn(list, { key: 'status', dir: 'asc' }, { statusOrder: ['todo', 'waiting', 'done'] }).map((x) => x.id)).toEqual(['t', 'w', 'd'])
    expect(sortByColumn(list, { key: 'due_date', dir: 'asc' }).map((x) => x.id)).toEqual(['d', 'w', 't'])
  })
  it('clic en-tête : asc → desc → manuel', () => {
    expect(nextSort(null, 'client')).toEqual({ key: 'client', dir: 'asc' })
    expect(nextSort({ key: 'client', dir: 'asc' }, 'client')).toEqual({ key: 'client', dir: 'desc' })
    expect(nextSort({ key: 'client', dir: 'desc' }, 'client')).toBeNull()
    expect(nextSort({ key: 'client', dir: 'desc' }, 'priority')).toEqual({ key: 'priority', dir: 'asc' })
  })
  it('reorderPositions : positions manquantes ou égales, la ligne arrive bien où on la lâche', () => {
    const all = [t({ id: 'a', position: -1 }), t({ id: 'b', position: null }), t({ id: 'c', position: null }), t({ id: 'd', position: null })]
    const apply = (ch: { id: string; position: number }[]) => sortTasks(all.map((x) => ({ ...x, position: ch.find((c) => c.id === x.id)?.position ?? x.position }))).map((x) => x.id)
    expect(apply(reorderPositions(all, 'd', 'b', false))).toEqual(['a', 'd', 'b', 'c'])
    expect(apply(reorderPositions(all, 'a', 'c', true))).toEqual(['b', 'c', 'a', 'd'])
    expect(reorderPositions(all, 'a', 'a', true)).toEqual([])
  })
})

import { personChipStyle } from './tasks'
describe('personChipStyle', () => {
  it('texte lisible selon la couleur de fond', () => {
    expect(personChipStyle('#facc15')?.color).toBe('#111827') // jaune → noir
    expect(personChipStyle('#1e3a8a')?.color).toBe('#ffffff') // bleu foncé → blanc
    expect(personChipStyle(null)).toBeUndefined()
  })
})
