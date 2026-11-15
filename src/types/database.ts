/**
 * Hand-written row types matching supabase/migrations/001_initial_schema.sql.
 * Update these whenever the schema changes.
 */

export type Profile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
  email: string | null;
  created_at: string;
};

export type Project = {
  id: string;
  name: string;
  status: 'active' | 'archived';
  created_by: string;
  created_at: string;
};

export type ProjectMember = {
  project_id: string;
  user_id: string;
  joined_at: string;
};

export type Branch = {
  id: string;
  project_id: string;
  name: string;
  /** Allocated budget in hours (stored as NUMERIC in DB, comes back as number via JS driver) */
  allocated_hours: number;
  created_at: string;
};

export type BranchAssignment = {
  branch_id: string;
  user_id: string;
  assigned_at: string;
};

/** Branch row extended with its assignments and the assigned profiles, as returned by getBranches. */
export type BranchWithAssignments = Branch & {
  branch_assignments: Array<{ user_id: string; profiles: { full_name: string | null } | null }>
};

export type TimeEntry = {
  id: string;
  branch_id: string;
  user_id: string;
  /** ISO-8601 UTC timestamp */
  started_at: string;
  /** ISO-8601 UTC timestamp, or null when the timer is still running */
  ended_at: string | null;
  /** Total elapsed seconds, or null when the timer is still running */
  duration_seconds: number | null;
  created_at: string;
};

/**
 * Supabase Database type map — used as the generic parameter for
 * createBrowserClient<Database>() / createServerClient<Database>().
 *
 * Each table entry includes `Relationships: []` to satisfy the GenericTable
 * constraint required by @supabase/supabase-js v2.119+.
 */
export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: Omit<Profile, 'created_at'> & { created_at?: string };
        Update: Partial<Omit<Profile, 'id'>>;
        Relationships: [];
      };
      projects: {
        Row: Project;
        Insert: Omit<Project, 'id' | 'created_at'> & { id?: string; created_at?: string };
        Update: Partial<Omit<Project, 'id' | 'created_by' | 'created_at'>>;
        Relationships: [];
      };
      project_members: {
        Row: ProjectMember;
        Insert: Omit<ProjectMember, 'joined_at'> & { joined_at?: string };
        Update: never;
        Relationships: [];
      };
      branches: {
        Row: Branch;
        Insert: Omit<Branch, 'id' | 'created_at'> & { id?: string; created_at?: string };
        Update: Partial<Omit<Branch, 'id' | 'project_id' | 'created_at'>>;
        Relationships: [];
      };
      branch_assignments: {
        Row: BranchAssignment;
        Insert: Omit<BranchAssignment, 'assigned_at'> & { assigned_at?: string };
        Update: never;
        Relationships: [];
      };
      time_entries: {
        Row: TimeEntry;
        Insert: Omit<TimeEntry, 'id' | 'created_at'> & { id?: string; created_at?: string };
        Update: Partial<Omit<TimeEntry, 'id' | 'user_id' | 'created_at'>>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      start_timer: {
        Args: { p_branch_id: string };
        Returns: TimeEntry[];
      };
      stop_timer: {
        Args: Record<string, never>;
        Returns: TimeEntry[];
      };
    };
    Enums: {
      project_status: 'active' | 'archived';
    };
  };
};
