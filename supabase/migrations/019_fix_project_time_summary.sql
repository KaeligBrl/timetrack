-- Fix get_project_time_summary: the LEFT JOIN between branches and time_entries
-- caused allocated_hours to be multiplied by the number of time entries (fan-out).
-- Use two separate subqueries instead.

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
    allocated.total                    AS allocated_seconds,
    actual.total                       AS actual_seconds,
    allocated.total - actual.total     AS delta_seconds
  FROM
    (
      SELECT COALESCE(SUM(ROUND(b.allocated_hours * 3600)::bigint), 0) AS total
      FROM public.branches b
      WHERE b.project_id = p_project_id
    ) allocated,
    (
      SELECT COALESCE(SUM(te.duration_seconds)::bigint, 0) AS total
      FROM public.time_entries te
      JOIN public.branches b ON b.id = te.branch_id
      WHERE b.project_id = p_project_id
        AND te.ended_at IS NOT NULL
    ) actual
  WHERE public.is_project_member(p_project_id);
$$;

REVOKE ALL ON FUNCTION public.get_project_time_summary(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_project_time_summary(uuid) TO authenticated;
