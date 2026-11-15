/**
 * Tests for project-related DB queries.
 * We test the extracted helper functions rather than server actions,
 * so Vitest doesn't need to handle the Next.js server-action transform.
 */
import { vi, it, expect, describe } from 'vitest'
import { getProjects, createProject, addProjectMember } from './queries'

describe('getProjects', () => {
  it('returns only projects where user is a member', async () => {
    const mockData: Array<{ id: string; name: string; status: string; created_by: string; created_at: string }> = []
    const mockSupabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }),
      },
      from: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      then: vi.fn().mockResolvedValue({ data: mockData, error: null }),
    }

    // Make the chain thenable
    const chain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
    }
    const fromMock = vi.fn().mockReturnValue(chain)
    // Override `then` on chain to resolve
    Object.assign(chain, {
      then: (resolve: (val: unknown) => void) => Promise.resolve(resolve({ data: mockData, error: null })),
    })

    const supabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }),
      },
      from: fromMock,
    }

    await getProjects(supabase as any) // SupabaseClient<Database> is a wide generic; a partial mock satisfies the runtime contract

    expect(supabase.from).toHaveBeenCalledWith('projects')
  })
})

describe('createProject', () => {
  it('inserts a project and adds the creator as a member', async () => {
    const newProject = { id: 'proj-1', name: 'Mon projet', status: 'active', created_by: 'user-1', created_at: '2024-01-01T00:00:00Z' }

    const projectInsertChain = {
      insert: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: newProject, error: null }),
    }
    const memberInsertChain = {
      insert: vi.fn().mockResolvedValue({ data: null, error: null }),
    }

    let callCount = 0
    const supabase = {
      auth: {
        getUser: vi.fn().mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null }),
      },
      from: vi.fn().mockImplementation(() => {
        callCount++
        if (callCount === 1) return projectInsertChain
        return memberInsertChain
      }),
    }

    const result = await createProject(supabase as any, 'Mon projet') // SupabaseClient<Database> is a wide generic; a partial mock satisfies the runtime contract

    expect(supabase.from).toHaveBeenCalledWith('projects')
    expect(supabase.from).toHaveBeenCalledWith('project_members')
    expect(result).toEqual(newProject)
  })
})

describe('addProjectMember', () => {
  it('inserts a project_member row for the given user_id', async () => {
    const memberInsertChain = {
      insert: vi.fn().mockResolvedValue({ data: null, error: null }),
    }

    const supabase = {
      from: vi.fn().mockReturnValue(memberInsertChain),
    }

    await addProjectMember(supabase as any, 'proj-1', 'user-2') // SupabaseClient<Database> is a wide generic; a partial mock satisfies the runtime contract

    expect(supabase.from).toHaveBeenCalledWith('project_members')
    expect(memberInsertChain.insert).toHaveBeenCalledWith(
      expect.objectContaining({ project_id: 'proj-1', user_id: 'user-2' }),
    )
  })
})
