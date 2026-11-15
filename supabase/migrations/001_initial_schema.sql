-- =============================================================================
-- TimeTrack – Initial Schema
-- Migration: 001_initial_schema.sql
-- Apply manually via Supabase SQL editor or CLI:
--   supabase db push
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Enable UUID extension (already enabled in Supabase, but guard just in case)
-- ---------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ---------------------------------------------------------------------------
-- profiles
-- Mirror of auth.users; created automatically via trigger on user sign-up.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name   TEXT,
  avatar_url  TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Users can read their own profile; project members can read each other's profiles
CREATE POLICY "project members can read each other profiles"
  ON public.profiles FOR SELECT
  USING (
    id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM project_members pm1
      JOIN project_members pm2 ON pm1.project_id = pm2.project_id
      WHERE pm1.user_id = auth.uid() AND pm2.user_id = id
    )
  );

CREATE POLICY "profiles: update own"
  ON public.profiles FOR UPDATE
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- ---------------------------------------------------------------------------
-- projects
-- ---------------------------------------------------------------------------
CREATE TYPE public.project_status AS ENUM ('active', 'archived');

CREATE TABLE IF NOT EXISTS public.projects (
  id          UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name        TEXT NOT NULL,
  status      public.project_status NOT NULL DEFAULT 'active',
  created_by  UUID NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;

-- Members of a project can see it; creator can see it immediately (before member row exists)
CREATE POLICY "projects: select for members"
  ON public.projects FOR SELECT
  USING (
    id IN (
      SELECT project_id
      FROM public.project_members
      WHERE user_id = auth.uid()
    )
    OR created_by = auth.uid()
  );

-- Only the creator can insert a project (then also add themselves as member)
CREATE POLICY "projects: insert by creator"
  ON public.projects FOR INSERT
  WITH CHECK (created_by = auth.uid());

-- Only the creator can update or archive a project
CREATE POLICY "projects: update by creator"
  ON public.projects FOR UPDATE
  USING (created_by = auth.uid())
  WITH CHECK (created_by = auth.uid());

-- ---------------------------------------------------------------------------
-- project_members
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.project_members (
  project_id  UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  joined_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (project_id, user_id)
);

-- Helper: check project membership without triggering RLS on project_members.
-- SECURITY DEFINER bypasses RLS so the function can read the table directly,
-- breaking the infinite-recursion cycle (SQLSTATE 42P17) that would occur if
-- the project_members SELECT policy subqueried project_members itself.
CREATE OR REPLACE FUNCTION public.is_project_member(p_project_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.project_members
    WHERE project_id = p_project_id
      AND user_id = auth.uid()
  );
$$;

ALTER TABLE public.project_members ENABLE ROW LEVEL SECURITY;

-- Members can see all membership rows for projects they belong to
-- (needed by Tasks 3-6 to list teammates on a project).
-- Uses the SECURITY DEFINER helper to avoid infinite recursion.
CREATE POLICY "project_members: select for members"
  ON public.project_members FOR SELECT
  USING (public.is_project_member(project_id));

-- Project creator can add members
CREATE POLICY "project_members: insert by creator"
  ON public.project_members FOR INSERT
  WITH CHECK (
    project_id IN (
      SELECT id FROM public.projects WHERE created_by = auth.uid()
    )
  );

-- Project creator can remove members
CREATE POLICY "project_members: delete by creator"
  ON public.project_members FOR DELETE
  USING (
    project_id IN (
      SELECT id FROM public.projects WHERE created_by = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- branches
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.branches (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id       UUID NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  name             TEXT NOT NULL,
  allocated_hours  NUMERIC(10, 2) NOT NULL DEFAULT 0,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;

-- Project members can see branches belonging to their projects
CREATE POLICY "branches: select for project members"
  ON public.branches FOR SELECT
  USING (
    project_id IN (
      SELECT project_id
      FROM public.project_members
      WHERE user_id = auth.uid()
    )
  );

-- Project creator can insert branches
CREATE POLICY "branches: insert by project creator"
  ON public.branches FOR INSERT
  WITH CHECK (
    project_id IN (
      SELECT id FROM public.projects WHERE created_by = auth.uid()
    )
  );

-- Project creator can update branches
CREATE POLICY "branches: update by project creator"
  ON public.branches FOR UPDATE
  USING (
    project_id IN (
      SELECT id FROM public.projects WHERE created_by = auth.uid()
    )
  )
  WITH CHECK (
    project_id IN (
      SELECT id FROM public.projects WHERE created_by = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- branch_assignments
-- Which users are assigned to which branches.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.branch_assignments (
  branch_id   UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (branch_id, user_id)
);

ALTER TABLE public.branch_assignments ENABLE ROW LEVEL SECURITY;

-- Project members can see all assignments on their projects (I7)
CREATE POLICY "project members can read branch assignments"
  ON public.branch_assignments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM project_members
      WHERE project_id = (SELECT project_id FROM branches WHERE id = branch_id)
      AND user_id = auth.uid()
    )
  );

-- Project creator can assign users to branches; assignee must already be a project member (I6)
CREATE POLICY "project creators can assign users to branches"
  ON public.branch_assignments FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM projects p
      WHERE p.id = (SELECT project_id FROM branches WHERE id = branch_id)
      AND p.created_by = auth.uid()
    )
    AND EXISTS (
      SELECT 1 FROM project_members
      WHERE project_id = (SELECT project_id FROM branches WHERE id = branch_id)
      AND user_id = NEW.user_id
    )
  );

-- Project creator can remove assignments
CREATE POLICY "branch_assignments: delete by project creator"
  ON public.branch_assignments FOR DELETE
  USING (
    branch_id IN (
      SELECT b.id
      FROM public.branches b
      JOIN public.projects p ON p.id = b.project_id
      WHERE p.created_by = auth.uid()
    )
  );

-- ---------------------------------------------------------------------------
-- time_entries
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.time_entries (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  branch_id        UUID NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  user_id          UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  started_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at         TIMESTAMPTZ,
  duration_seconds INTEGER,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  CONSTRAINT time_entries_ended_after_started
    CHECK (ended_at IS NULL OR ended_at > started_at),
  CONSTRAINT time_entries_duration_positive
    CHECK (duration_seconds IS NULL OR duration_seconds > 0)
);

-- Partial unique index: enforce one active timer per user at a time.
-- This is the key business rule: a user cannot have two ongoing timers.
CREATE UNIQUE INDEX one_active_timer_per_user
  ON public.time_entries (user_id)
  WHERE ended_at IS NULL;

ALTER TABLE public.time_entries ENABLE ROW LEVEL SECURITY;

-- Users can see time entries for branches of projects they are members of
CREATE POLICY "time_entries: select for project members"
  ON public.time_entries FOR SELECT
  USING (
    branch_id IN (
      SELECT b.id
      FROM public.branches b
      WHERE b.project_id IN (
        SELECT project_id
        FROM public.project_members
        WHERE user_id = auth.uid()
      )
    )
  );

-- INSERT and UPDATE policies intentionally omitted: writes only go through the
-- start_timer/stop_timer SECURITY DEFINER RPCs which bypass RLS entirely.
-- Direct INSERT/UPDATE are not permitted to prevent users setting arbitrary duration_seconds.

-- Users can delete their own time entries
CREATE POLICY "time_entries: delete own"
  ON public.time_entries FOR DELETE
  USING (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Trigger: auto-create a profile row when a new user signs up
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.raw_user_meta_data ->> 'full_name',
    NEW.raw_user_meta_data ->> 'avatar_url'
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ---------------------------------------------------------------------------
-- PostgREST embed FK paths: branch_assignments and time_entries must reference
-- public.profiles (not auth.users) so PostgREST can build embed routes (C2).
-- ---------------------------------------------------------------------------
ALTER TABLE public.branch_assignments
  ADD CONSTRAINT branch_assignments_user_id_profiles_fkey
  FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;

ALTER TABLE public.time_entries
  ADD CONSTRAINT time_entries_user_id_profiles_fkey
  FOREIGN KEY (user_id) REFERENCES public.profiles(id) ON DELETE CASCADE;
