import { describe, expect, it } from 'vitest'
import { groupEntriesByDayNote, noteKey } from './entry-groups'

const e = (branch_id: string, started_at: string, minutes: number, note: string | null) => ({
  branch_id, started_at, ended_at: new Date(new Date(started_at).getTime() + minutes * 60000).toISOString(), duration_seconds: minutes * 60, note,
})

describe('groupEntriesByDayNote', () => {
  it('cumule le même texte le même jour sur le même projet', () => {
    const g = groupEntriesByDayNote([e('b1', '2026-12-22T08:00:00Z', 20, 'Logo'), e('b1', '2026-12-22T14:00:00Z', 30, ' logo ')])
    expect(g).toHaveLength(1)
    expect(g[0].total_seconds).toBe(50 * 60)
    expect(g[0].entries).toHaveLength(2)
  })

  it('sépare les textes, les jours et les projets différents', () => {
    const g = groupEntriesByDayNote([
      e('b1', '2026-12-22T08:00:00Z', 20, 'Logo'),
      e('b1', '2026-12-22T09:00:00Z', 20, 'Maquette'),
      e('b1', '2026-12-23T08:00:00Z', 20, 'Logo'),
      e('b2', '2026-12-22T08:00:00Z', 20, 'Logo'),
    ])
    expect(g).toHaveLength(4)
  })

  it('regroupe aussi les sessions sans texte', () => {
    const g = groupEntriesByDayNote([e('b1', '2026-12-22T08:00:00Z', 10, null), e('b1', '2026-12-22T09:00:00Z', 10, '')])
    expect(g).toHaveLength(1)
    expect(g[0].note).toBeNull()
  })

  it('ignore accents et casse dans la clé', () => {
    expect(noteKey('Réunion  Client')).toBe(noteKey('reunion client'))
  })
})
