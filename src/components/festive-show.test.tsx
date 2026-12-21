// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
vi.mock('./festive.css', () => ({}))
import { Festive } from './festive'

it('feu d’artifice et confettis : à l’arrivée, puis toutes les 3 minutes', async () => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  vi.useFakeTimers()
  const channel = { on: () => channel, subscribe: () => channel }
  const q: Record<string, unknown> = { eq: () => q, maybeSingle: async () => ({ data: { festive_pref: 'nouvel_an', full_name: 'Test' }, error: null }) }
  const client = { auth: { getUser: async () => ({ data: { user: { id: 'u1' } } }) }, channel: () => channel, removeChannel: () => undefined, from: () => ({ select: () => q }) }
  const box = document.createElement('div'), root = createRoot(box)
  const seen = () => [box.querySelectorAll('.festive-burst').length > 0, box.querySelectorAll('.festive-confetti').length > 0]
  const wait = (s: number) => act(async () => { await vi.advanceTimersByTimeAsync(s * 1000) })
  await act(async () => root.render(<Festive client={client} />))
  await wait(1); expect(seen()).toEqual([true, true])
  await wait(20); expect(seen()).toEqual([false, false])
  await wait(155); expect(seen()).toEqual([false, false])
  await wait(6); expect(seen()).toEqual([true, true])
  await wait(20); expect(seen()).toEqual([false, false])
  await wait(160); expect(seen()).toEqual([true, true])
  await act(async () => root.unmount()); vi.useRealTimers()
})
