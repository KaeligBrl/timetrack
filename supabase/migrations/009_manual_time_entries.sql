-- Migration 009: secure manual time entry creation.
-- Users may only log time against branches they are assigned to.
-- Overlapping entries (including an active timer) are rejected to prevent
-- accidentally counting the same time twice.

CREATE OR REPLACE FUNCTION public.create_manual_time_entry(
  p_branch_id uuid,
  p_started_at timestamptz,
  p_ended_at timestamptz
)
RETURNS SETOF public.time_entries
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_duration integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF p_started_at IS NULL OR p_ended_at IS NULL OR p_ended_at <= p_started_at THEN
    RAISE EXCEPTION 'invalid_time_range';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.branch_assignments
    WHERE branch_id = p_branch_id AND user_id = v_uid
  ) THEN
    RAISE EXCEPTION 'not_assigned';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.time_entries
    WHERE user_id = v_uid
      AND started_at < p_ended_at
      AND COALESCE(ended_at, 'infinity'::timestamptz) > p_started_at
  ) THEN
    RAISE EXCEPTION 'time_overlap';
  END IF;

  v_duration := FLOOR(EXTRACT(EPOCH FROM (p_ended_at - p_started_at)))::integer;
  IF v_duration < 1 THEN
    RAISE EXCEPTION 'invalid_time_range';
  END IF;

  RETURN QUERY
  INSERT INTO public.time_entries (
    branch_id, user_id, started_at, ended_at, duration_seconds
  )
  VALUES (
    p_branch_id, v_uid, p_started_at, p_ended_at, v_duration
  )
  RETURNING *;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_manual_time_entry(uuid, timestamptz, timestamptz) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_manual_time_entry(uuid, timestamptz, timestamptz) TO authenticated;
