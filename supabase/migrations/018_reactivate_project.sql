-- RPC: reactivate a completed project (creator only)
CREATE OR REPLACE FUNCTION public.reactivate_project(p_project_id uuid)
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
  SET status       = 'active',
      completed_at = NULL
  WHERE id         = p_project_id
    AND created_by = v_user_id
    AND status     = 'completed';

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.reactivate_project(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reactivate_project(uuid) TO authenticated;
