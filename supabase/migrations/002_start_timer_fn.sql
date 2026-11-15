-- Migration 002: start_timer and stop_timer RPCs
--
-- start_timer: atomically stops any running timer and starts a new one on the
-- given branch. The partial unique index on (user_id) WHERE ended_at IS NULL
-- guarantees no two open entries can exist simultaneously.
-- Preflight ruling C5: branch assignment is validated before INSERT.
--
-- stop_timer: atomically stops the current user's running timer, computing
-- duration_seconds server-side. Returns 0 rows if no active timer.
--
-- C3 fix: both functions use SET search_path = public, schema-qualified tables,
-- GREATEST(1, ...) for duration, and explicit REVOKE/GRANT.

CREATE OR REPLACE FUNCTION public.start_timer(p_branch_id uuid)
RETURNS SETOF public.time_entries
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  -- C5: refuse if the caller is not assigned to this branch
  IF NOT EXISTS (
    SELECT 1 FROM public.branch_assignments
    WHERE branch_id = p_branch_id AND user_id = v_uid
  ) THEN
    RAISE EXCEPTION 'not_assigned';
  END IF;

  -- Stop any currently running timer
  UPDATE public.time_entries
    SET ended_at = now(),
        duration_seconds = GREATEST(1, EXTRACT(EPOCH FROM (now() - started_at))::integer)
    WHERE user_id = v_uid AND ended_at IS NULL;

  -- Start the new timer and return it
  RETURN QUERY
  INSERT INTO public.time_entries (branch_id, user_id, started_at)
  VALUES (p_branch_id, v_uid, now())
  RETURNING *;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.start_timer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.start_timer(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.stop_timer()
RETURNS SETOF public.time_entries
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE v_uid uuid := auth.uid();
BEGIN
  RETURN QUERY
  UPDATE public.time_entries
    SET ended_at = now(),
        duration_seconds = GREATEST(1, EXTRACT(EPOCH FROM (now() - started_at))::integer)
    WHERE user_id = v_uid AND ended_at IS NULL
  RETURNING *;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.stop_timer() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.stop_timer() TO authenticated;
