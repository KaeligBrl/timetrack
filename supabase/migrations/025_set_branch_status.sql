-- Terminer / réactiver une tâche.
-- La policy UPDATE de branches est réservée au créateur du projet : pour un
-- simple membre, l'UPDATE direct ne touche aucune ligne et échoue en silence.
-- Cette RPC SECURITY DEFINER autorise tout membre du projet (ou son créateur).

CREATE OR REPLACE FUNCTION public.set_branch_status(p_branch_id uuid, p_status text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_status NOT IN ('active', 'completed') THEN
    RAISE EXCEPTION 'invalid_status';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.branches b
    JOIN public.projects p ON p.id = b.project_id
    WHERE b.id = p_branch_id
      AND (
        p.created_by = auth.uid()
        OR EXISTS (
          SELECT 1 FROM public.project_members pm
          WHERE pm.project_id = p.id AND pm.user_id = auth.uid()
        )
      )
  ) THEN
    RAISE EXCEPTION 'not_allowed';
  END IF;

  UPDATE public.branches
  SET status = p_status,
      completed_at = CASE WHEN p_status = 'completed' THEN now() ELSE NULL END
  WHERE id = p_branch_id;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.set_branch_status(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_branch_status(uuid, text) TO authenticated;
