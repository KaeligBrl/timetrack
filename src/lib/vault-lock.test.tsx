// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { opened, secondsLeft, useVaultLock } from './vault-lock'

it('taper ou cliquer repousse le verrouillage, au plus une demande toutes les 30 s', async () => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  vi.useFakeTimers()
  const sent: string[] = []
  const call = vi.fn(async (b: Record<string, unknown>) => { sent.push(b.action as string); return { seconds: 300 } as never })
  let left = -1
  function Page() { left = useVaultLock(call); return null }
  const root = createRoot(document.createElement('div'))
  await act(async () => root.render(<Page />))
  act(() => opened({ unlock: 't.1', seconds: 300 }))
  await act(async () => { await vi.advanceTimersByTimeAsync(240_000) })
  expect(left).toBe(60)
  await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown')); await vi.advanceTimersByTimeAsync(1000) })
  expect(sent).toEqual(['extend'])
  expect(secondsLeft()).toBeGreaterThan(290)
  window.dispatchEvent(new KeyboardEvent('keydown')) // trop tôt : pas de nouvelle demande
  expect(sent).toHaveLength(1)
  await act(async () => { await vi.advanceTimersByTimeAsync(31_000); window.dispatchEvent(new Event('pointerdown')) })
  expect(sent).toHaveLength(2)
  call.mockResolvedValue({ seconds: 0 } as never) // plafond atteint : le délai en cours continue
  await act(async () => { await vi.advanceTimersByTimeAsync(31_000); window.dispatchEvent(new Event('input')); await vi.advanceTimersByTimeAsync(0) })
  const before = secondsLeft()
  await act(async () => { await vi.advanceTimersByTimeAsync(before * 1000) })
  expect(left).toBe(0)
  await act(async () => root.unmount()); vi.useRealTimers()
})
