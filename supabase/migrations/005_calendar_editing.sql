-- Allow users to move and resize their own time entries from the calendar.
-- The SECURITY DEFINER function still enforces ownership and overlap checks.
CREATE OR REPLACE FUNCTION public.update_time_entry_range(
  p_entry_id uuid,
  p_started_at timestamptz,
  p_ended_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_branch_id uuid;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF p_ended_at <= p_started_at THEN
    RAISE EXCEPTION 'invalid_time_range';
  END IF;

  SELECT branch_id INTO v_branch_id
  FROM public.time_entries
  WHERE id = p_entry_id AND user_id = v_user_id
  FOR UPDATE;

  IF v_branch_id IS NULL THEN
    RETURN false;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.time_entries te
    WHERE te.user_id = v_user_id
      AND te.id <> p_entry_id
      AND te.started_at < p_ended_at
      AND COALESCE(te.ended_at, 'infinity'::timestamptz) > p_started_at
  ) THEN
    RAISE EXCEPTION 'time_overlap';
  END IF;

  UPDATE public.time_entries
  SET started_at = p_started_at,
      ended_at = p_ended_at,
      duration_seconds = GREATEST(1, FLOOR(EXTRACT(EPOCH FROM (p_ended_at - p_started_at)))::integer)
  WHERE id = p_entry_id AND user_id = v_user_id;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.update_time_entry_range(uuid, timestamptz, timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_time_entry_range(uuid, timestamptz, timestamptz) TO authenticated;
