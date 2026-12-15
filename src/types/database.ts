/**
 * Hand-written row types matching the Supabase migrations.
 * Update these whenever the schema changes.
 */

export type Profile = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  full_name: string | null;
  avatar_url: string | null;
  email: string | null;
  /** Couleur personnelle (#RRGGBB), null = automatique. */
  color: string | null;
  created_at: string;
};

export type Project = {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'archived' | 'completed';
  created_by: string;
  created_at: string;
  color: string | null;
  completed_at: string | null;
  budget_ht: number | null;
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
  allocated_hours: number;
  allocation_period?: 'total' | 'monthly';
  due_date?: string | null;
  /** Accompagnement : durée d'une période en mois ; null = projet ponctuel */
  renewal_months?: number | null;
  /** Rendez-vous de bilan reliés */
  appointments?: { date: string }[];
  created_at: string;
  color: string | null;
  budget_ht: number | null;
  status: 'active' | 'completed';
  completed_at: string | null;
};

export type BranchAssignment = {
  branch_id: string;
  user_id: string;
  assigned_at: string;
};

export type BranchWithAssignments = Branch & {
  branch_assignments: Array<{
    user_id: string;
    profiles: { first_name: string | null; last_name: string | null; full_name: string | null } | null
  }>
};

export type TimeEntry = {
  id: string;
  branch_id: string;
  user_id: string;
  started_at: string;
  ended_at: string | null;
  duration_seconds: number | null;
  created_at: string;
};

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
        Insert: Omit<Project, 'id' | 'created_at' | 'slug'> & { id?: string; created_at?: string; slug?: string };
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
        Insert: Omit<Branch, 'id' | 'created_at' | 'status' | 'completed_at'> & { id?: string; created_at?: string; status?: string; completed_at?: string | null };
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
      start_timer: { Args: { p_branch_id: string }; Returns: TimeEntry[] };
      stop_timer: { Args: Record<string, never>; Returns: TimeEntry[] };
      create_manual_time_entry: { Args: { p_branch_id: string; p_started_at: string; p_ended_at: string }; Returns: TimeEntry[] };
      update_time_entry_range: { Args: { p_entry_id: string; p_started_at: string; p_ended_at: string }; Returns: boolean };
      create_project_with_member: {
        Args: { p_name: string; p_member_id?: string | null; p_budget_ht?: number | null };
        Returns: Project;
      };
      get_preferences: { Args: Record<string, never>; Returns: Record<string, string> };
      save_preferences: { Args: Record<string, string>; Returns: void };
      complete_project: { Args: { p_project_id: string }; Returns: boolean };
      reactivate_project: { Args: { p_project_id: string }; Returns: boolean };
      update_project_budget: { Args: { p_project_id: string; p_budget_ht: number }; Returns: boolean };
      update_branch_budget: { Args: { p_branch_id: string; p_budget_ht: number | null }; Returns: void };
      get_project_time_summary: {
        Args: { p_project_id: string };
        Returns: Array<{ allocated_seconds: number; actual_seconds: number; delta_seconds: number }>;
      };
    };
    Enums: { project_status: 'active' | 'archived' | 'completed' };
  };
};
