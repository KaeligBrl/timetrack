-- Add 'completed' status and completion tracking to projects.
-- Provides a SECURITY DEFINER RPC so the web/Swift apps can mark a project done
-- without needing a direct UPDATE RLS policy.

-- 1. Extend the enum
ALTER TYPE public.project_status ADD VALUE IF NOT EXISTS 'completed';

-- 2. Add completed_at timestamp
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

-- 3. RPC: mark a project as completed (creator only)
CREATE OR REPLACE FUNCTION public.complete_project(p_project_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  UPDATE public.projects
  SET status = 'completed',
      completed_at = NOW()
  WHERE id = p_project_id
    AND created_by = v_user_id
    AND status = 'active';

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_project(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_project(uuid) TO authenticated;

-- 4. RPC: get time summary for a project (allocated vs actual)
CREATE OR REPLACE FUNCTION public.get_project_time_summary(p_project_id uuid)
RETURNS TABLE (
  allocated_seconds bigint,
  actual_seconds    bigint,
  delta_seconds     bigint
)
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT
    COALESCE(SUM(ROUND(b.allocated_hours * 3600)::bigint), 0) AS allocated_seconds,
    COALESCE(SUM(te.duration_seconds)::bigint, 0)             AS actual_seconds,
    COALESCE(SUM(ROUND(b.allocated_hours * 3600)::bigint), 0)
      - COALESCE(SUM(te.duration_seconds)::bigint, 0)         AS delta_seconds
  FROM public.branches b
  LEFT JOIN public.time_entries te ON te.branch_id = b.id AND te.ended_at IS NOT NULL
  WHERE b.project_id = p_project_id
    AND public.is_project_member(p_project_id);
$$;

REVOKE ALL ON FUNCTION public.get_project_time_summary(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_project_time_summary(uuid) TO authenticated;
