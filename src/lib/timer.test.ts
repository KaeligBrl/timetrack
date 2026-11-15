/**
 * Tests for timer functions: startTimer, stopTimer, getActiveTimer.
 * We mock the Supabase client to test only the function logic.
 */
import { vi, it, expect, describe } from 'vitest'
import { startTimer, stopTimer, getActiveTimer } from './timer'

const mockEntry = {
  id: 'entry-1',
  branch_id: 'branch-1',
  user_id: 'user-1',
  started_at: '2024-01-01T10:00:00Z',
  ended_at: null,
  duration_seconds: null,
  created_at: '2024-01-01T10:00:00Z',
}

const mockStoppedEntry = {
  ...mockEntry,
  ended_at: '2024-01-01T11:00:00Z',
  duration_seconds: 3600,
}

describe('startTimer', () => {
  it('calls rpc start_timer with p_branch_id and returns the new entry', async () => {
    const rpcMock = vi.fn().mockResolvedValue({ data: [mockEntry], error: null })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = { rpc: rpcMock } as any // partial mock satisfying the runtime contract

    const result = await startTimer(supabase, 'branch-1')

    expect(rpcMock).toHaveBeenCalledWith('start_timer', { p_branch_id: 'branch-1' })
    expect(result).toMatchObject({ branch_id: 'branch-1', ended_at: null })
  })

  it('returns an error object when the rpc returns an error', async () => {
    const rpcMock = vi.fn().mockResolvedValue({ data: null, error: { message: 'not_assigned' } })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = { rpc: rpcMock } as any // partial mock satisfying the runtime contract

    const result = await startTimer(supabase, 'branch-1')

    expect(result).toEqual({ error: 'not_assigned' })
  })
})

describe('stopTimer', () => {
  it('calls rpc stop_timer and returns the stopped entry', async () => {
    const rpcMock = vi.fn().mockResolvedValue({ data: [mockStoppedEntry], error: null })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = { rpc: rpcMock } as any // partial mock satisfying the runtime contract

    const result = await stopTimer(supabase)

    expect(rpcMock).toHaveBeenCalledWith('stop_timer')
    expect(result).toMatchObject({ ended_at: '2024-01-01T11:00:00Z', duration_seconds: 3600 })
  })

  it('returns no_active_timer when none running (rpc returns 0 rows)', async () => {
    // RPC success but 0 rows returned → no active timer
    const rpcMock = vi.fn().mockResolvedValue({ data: [], error: null })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = { rpc: rpcMock } as any // partial mock satisfying the runtime contract

    const result = await stopTimer(supabase)

    expect(result).toEqual({ error: 'no_active_timer' })
  })

  it('propagates a real DB error (not masked as no_active_timer)', async () => {
    // A connection/permission error must not silently become 'no_active_timer'
    const rpcMock = vi.fn().mockResolvedValue({ data: null, error: { message: 'connection refused' } })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = { rpc: rpcMock } as any // partial mock satisfying the runtime contract

    const result = await stopTimer(supabase)

    expect(result).toEqual({ error: 'connection refused' })
  })

  it('is idempotent — returns no_active_timer when called twice', async () => {
    // First call: 1 row returned; second call: 0 rows → no_active_timer
    let callCount = 0
    const rpcMock = vi.fn().mockImplementation(() => {
      callCount++
      return Promise.resolve(
        callCount === 1
          ? { data: [mockStoppedEntry], error: null }
          : { data: [], error: null },
      )
    })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = { rpc: rpcMock } as any // partial mock satisfying the runtime contract

    const first = await stopTimer(supabase)
    const second = await stopTimer(supabase)

    expect(first).toMatchObject({ ended_at: '2024-01-01T11:00:00Z' })
    expect(second).toEqual({ error: 'no_active_timer' })
  })
})

describe('getActiveTimer', () => {
  it('returns the running entry when one exists', async () => {
    const selectChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: mockEntry, error: null }),
    }
    const supabaseObj = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }),
      },
      from: vi.fn().mockReturnValue(selectChain),
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = supabaseObj as any // partial mock satisfying the runtime contract

    const result = await getActiveTimer(supabase)

    expect(result).toMatchObject({ branch_id: 'branch-1', ended_at: null })
  })

  it('returns null when no active timer', async () => {
    const selectChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      limit: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: null, error: { code: 'PGRST116' } }),
    }
    const supabaseObj = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }),
      },
      from: vi.fn().mockReturnValue(selectChain),
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const supabase = supabaseObj as any // partial mock satisfying the runtime contract

    const result = await getActiveTimer(supabase)

    expect(result).toBeNull()
  })
})
