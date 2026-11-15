/**
 * Test for signIn business logic.
 * We test the extracted helper (signInWithPassword from @/lib/auth) rather
 * than the 'use server' action directly, so Vitest doesn't need to handle the
 * Next.js server-action transform. The action is a thin wrapper around this fn.
 */
import { vi, it, expect, describe } from 'vitest'
import { signInWithPassword } from '@/lib/auth'

describe('signInWithPassword', () => {
  it('returns error message on bad credentials', async () => {
    const mockSupabase = {
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({
          data: null,
          error: { message: 'Invalid login credentials' },
        }),
      },
    }

    const result = await signInWithPassword(
      'bad@example.com',
      'wrong',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      mockSupabase as any, // SupabaseClient<Database> is a wide generic; a partial mock satisfies the runtime contract
    )

    expect(result).toEqual({ error: 'Invalid login credentials' })
  })

  it('returns null on success', async () => {
    const mockSupabase = {
      auth: {
        signInWithPassword: vi.fn().mockResolvedValue({
          data: { user: { id: 'user-1' } },
          error: null,
        }),
      },
    }

    const result = await signInWithPassword(
      'good@example.com',
      'correct',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      mockSupabase as any, // SupabaseClient<Database> is a wide generic; a partial mock satisfies the runtime contract
    )

    expect(result).toBeNull()
  })
})
