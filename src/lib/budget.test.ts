import { it, expect, describe } from 'vitest'
import { computeBranchStats, groupIntoSessions } from './budget'

it('returns 0% when no time logged', () => {
  expect(computeBranchStats({ allocated_hours: 9, logged_seconds: 0 }))
    .toEqual({ consumed_pct: 0, remaining_seconds: 32400 })
})

it('guard: allocated_hours = 0 → consumed_pct = 0 not Infinity', () => {
  expect(computeBranchStats({ allocated_hours: 0, logged_seconds: 3600 }))
    .toEqual({ consumed_pct: 0, remaining_seconds: 0 })
})

it('rounds consumed_pct to one decimal', () => {
  expect(computeBranchStats({ allocated_hours: 9, logged_seconds: 8100 })).toMatchObject({ consumed_pct: 25 })
})

describe('groupIntoSessions', () => {
  it('groups consecutive entries within 30 min into one session', () => {
    const entries = [
      { started_at: '2026-11-14T09:00:00Z', ended_at: '2026-11-14T09:30:00Z', duration_seconds: 1800 },
      { started_at: '2026-11-14T09:35:00Z', ended_at: '2026-11-14T10:00:00Z', duration_seconds: 1500 }, // gap < 30min → same session
      { started_at: '2026-11-14T11:00:00Z', ended_at: '2026-11-14T11:30:00Z', duration_seconds: 1800 }, // gap > 30min → new session
    ]
    expect(groupIntoSessions(entries, 30)).toHaveLength(2)
    expect(groupIntoSessions(entries, 30)[0].total_seconds).toBe(3300)
  })
})
