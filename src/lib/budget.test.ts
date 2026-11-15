import { it, expect } from 'vitest'
import { computeBranchStats } from './budget'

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
