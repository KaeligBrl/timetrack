/**
 * Tests for project-related DB queries.
 * We test the extracted helper functions rather than server actions,
 * so Vitest doesn't need to handle the Next.js server-action transform.
 */
import { vi, it, expect, describe } from 'vitest'
import { getProjects, createProject, addProjectMember, getBranches, getUserBranchesForProject, createBranch, assignUserToBranch } from './queries'

describe('getProjects', () => {
  it('returns only projects where user is a member', async () => {
    const mockData: Array<{ id: string; name: string; status: string; created_by: string; created_at: string }> = []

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

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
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

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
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

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await addProjectMember(supabase as any, 'proj-1', 'user-2') // SupabaseClient<Database> is a wide generic; a partial mock satisfies the runtime contract

    expect(supabase.from).toHaveBeenCalledWith('project_members')
    expect(memberInsertChain.insert).toHaveBeenCalledWith(
      expect.objectContaining({ project_id: 'proj-1', user_id: 'user-2' }),
    )
  })
})

describe('getBranches', () => {
  it('returns all branches for a project', async () => {
    const mockBranches = [
      { id: 'branch-1', project_id: 'proj-1', name: 'Branche A', allocated_hours: 10, created_at: '2024-01-01T00:00:00Z' },
      { id: 'branch-2', project_id: 'proj-1', name: 'Branche B', allocated_hours: 20, created_at: '2024-01-02T00:00:00Z' },
    ]

    const selectChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockResolvedValue({ data: mockBranches, error: null }),
    }

    const supabase = {
      from: vi.fn().mockReturnValue(selectChain),
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await getBranches(supabase as any, 'proj-1') // SupabaseClient<Database> is a wide generic; a partial mock satisfies the runtime contract

    expect(supabase.from).toHaveBeenCalledWith('branches')
    expect(selectChain.eq).toHaveBeenCalledWith('project_id', 'proj-1')
    expect(result).toEqual(mockBranches)
  })
})

describe('getUserBranchesForProject', () => {
  it('filters by assignment — returns only branches the user is assigned to', async () => {
    const mockBranches = [
      { id: 'branch-1', project_id: 'proj-1', name: 'Branche A', allocated_hours: 10, created_at: '2024-01-01T00:00:00Z' },
    ]

    const selectChain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
    }
    // The chain ends with the second .eq resolving
    Object.assign(selectChain, {
      then: (resolve: (val: unknown) => void) =>
        Promise.resolve(resolve({ data: [{ branches: mockBranches[0] }], error: null })),
    })

    const supabase = {
      from: vi.fn().mockReturnValue(selectChain),
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await getUserBranchesForProject(supabase as any, 'proj-1', 'user-1') // SupabaseClient<Database> is a wide generic; a partial mock satisfies the runtime contract

    expect(supabase.from).toHaveBeenCalledWith('branch_assignments')
    expect(selectChain.select).toHaveBeenCalledWith('branches!inner(*)')
    expect(selectChain.eq).toHaveBeenCalledWith('user_id', 'user-1')
    expect(selectChain.eq).toHaveBeenCalledWith('branches.project_id', 'proj-1')
    expect(result).toEqual(mockBranches)
  })
})

describe('createBranch', () => {
  it('inserts a branch row and returns the created branch', async () => {
    const newBranch = { id: 'branch-1', project_id: 'proj-1', name: 'Branche A', allocated_hours: 10, created_at: '2024-01-01T00:00:00Z' }

    const insertChain = {
      insert: vi.fn().mockReturnThis(),
      select: vi.fn().mockReturnThis(),
      single: vi.fn().mockResolvedValue({ data: newBranch, error: null }),
    }

    const supabase = {
      from: vi.fn().mockReturnValue(insertChain),
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await createBranch(supabase as any, 'proj-1', 'Branche A', 10) // SupabaseClient<Database> is a wide generic; a partial mock satisfies the runtime contract

    expect(supabase.from).toHaveBeenCalledWith('branches')
    expect(insertChain.insert).toHaveBeenCalledWith(
      expect.objectContaining({ project_id: 'proj-1', name: 'Branche A', allocated_hours: 10 }),
    )
    expect(result).toEqual(newBranch)
  })
})

describe('assignUserToBranch', () => {
  it('inserts a branch_assignment row for the given user and branch', async () => {
    const insertChain = {
      insert: vi.fn().mockResolvedValue({ data: null, error: null }),
    }

    const supabase = {
      from: vi.fn().mockReturnValue(insertChain),
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await assignUserToBranch(supabase as any, 'branch-1', 'user-1') // SupabaseClient<Database> is a wide generic; a partial mock satisfies the runtime contract

    expect(supabase.from).toHaveBeenCalledWith('branch_assignments')
    expect(insertChain.insert).toHaveBeenCalledWith(
      expect.objectContaining({ branch_id: 'branch-1', user_id: 'user-1' }),
    )
  })
})
