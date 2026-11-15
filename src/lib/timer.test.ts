/**
 * Tests for timer functions: startTimer, stopTimer, getActiveTimer.
 * We mock the Supabase client to test only the function logic.
 */
import { vi, it, expect, describe, beforeEach } from 'vitest'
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
    const supabase = { rpc: rpcMock } as any // partial mock satisfying the runtime contract

    const result = await startTimer(supabase, 'branch-1')

    expect(rpcMock).toHaveBeenCalledWith('start_timer', { p_branch_id: 'branch-1' })
    expect(result).toMatchObject({ branch_id: 'branch-1', ended_at: null })
  })

  it('returns an error object when the rpc returns an error', async () => {
    const rpcMock = vi.fn().mockResolvedValue({ data: null, error: { message: 'not_assigned' } })
    const supabase = { rpc: rpcMock } as any // partial mock satisfying the runtime contract

    const result = await startTimer(supabase, 'branch-1')

    expect(result).toEqual({ error: 'not_assigned' })
  })
})

describe('stopTimer', () => {
  it('updates ended_at and returns the stopped entry', async () => {
    const updateChain = {
      update: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      select: vi.fn().mockResolvedValue({ data: [mockStoppedEntry], error: null }),
    }
    const supabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }),
      },
      from: vi.fn().mockReturnValue(updateChain),
    } as any // partial mock satisfying the runtime contract

    const result = await stopTimer(supabase)

    expect(supabase.from).toHaveBeenCalledWith('time_entries')
    expect(result).toMatchObject({ ended_at: '2024-01-01T11:00:00Z' })
  })

  it('returns no_active_timer when none running', async () => {
    // Simulate an empty data array — 0 rows updated
    const updateChain = {
      update: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      select: vi.fn().mockResolvedValue({ data: [], error: null }),
    }
    const supabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }),
      },
      from: vi.fn().mockReturnValue(updateChain),
    } as any // partial mock satisfying the runtime contract

    const result = await stopTimer(supabase)

    expect(result).toEqual({ error: 'no_active_timer' })
  })

  it('is idempotent — returns no_active_timer when called twice', async () => {
    // First call: 1 row updated
    // Second call: 0 rows updated → no_active_timer
    let callCount = 0
    const makeChain = (rows: unknown[]) => ({
      update: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      select: vi.fn().mockResolvedValue({ data: rows, error: null }),
    })

    const supabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }),
      },
      from: vi.fn().mockImplementation(() => {
        callCount++
        return callCount === 1 ? makeChain([mockStoppedEntry]) : makeChain([])
      }),
    } as any // partial mock satisfying the runtime contract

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
    const supabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }),
      },
      from: vi.fn().mockReturnValue(selectChain),
    } as any // partial mock satisfying the runtime contract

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
    const supabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }),
      },
      from: vi.fn().mockReturnValue(selectChain),
    } as any // partial mock satisfying the runtime contract

    const result = await getActiveTimer(supabase)

    expect(result).toBeNull()
  })
})
