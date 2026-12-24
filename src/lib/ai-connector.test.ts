import { describe, it, expect } from 'vitest'
import { aiState } from './ai-connector'

const now = new Date('2026-12-24T12:00:00Z').getTime()
describe('aiState', () => {
  it('pas de clé', () => expect(aiState({ has_key: false, created_at: null, last_seen_at: null }, now)).toBe('none'))
  it('jamais connecté', () => expect(aiState({ has_key: true, created_at: '2026-12-24T10:00:00Z', last_seen_at: null }, now)).toBe('never'))
  it('connecté récemment', () => expect(aiState({ has_key: true, created_at: null, last_seen_at: '2026-12-23T12:00:00Z' }, now)).toBe('connected'))
  it('déconnecté après 7 jours', () => expect(aiState({ has_key: true, created_at: null, last_seen_at: '2026-12-10T12:00:00Z' }, now)).toBe('disconnected'))
})

import { formatClock } from './ai-connector'
describe('formatClock', () => {
  it('h:mm:ss', () => { expect(formatClock(0)).toBe('0:00:00'); expect(formatClock(3723)).toBe('1:02:03'); expect(formatClock(-5)).toBe('0:00:00') })
})
