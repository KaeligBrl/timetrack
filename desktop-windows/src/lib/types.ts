export type Project = {
  id: string
  name: string
  slug: string
  status: 'active' | 'archived' | 'completed'
  created_by: string
  created_at: string
  color: string | null
  completed_at: string | null
  budget_ht: number | null
}

export type Branch = {
  id: string
  project_id: string
  name: string
  allocated_hours: number
  created_at: string
  color: string | null
  budget_ht: number | null
  status: 'active' | 'completed'
  completed_at: string | null
}

export type TimeEntry = {
  id: string
  branch_id: string
  user_id: string
  started_at: string
  ended_at: string | null
  duration_seconds: number | null
  created_at: string
}

export type Profile = {
  id: string
  first_name: string | null
  last_name: string | null
  full_name: string | null
  email: string | null
}
