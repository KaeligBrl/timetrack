-- Budget devis par tâche (branche)

ALTER TABLE public.branches
  ADD COLUMN IF NOT EXISTS budget_ht NUMERIC(12, 2) DEFAULT NULL;

-- RPC pour mettre à jour le budget d'une tâche
CREATE OR REPLACE FUNCTION public.update_branch_budget(
  p_branch_id uuid,
  p_budget_ht numeric
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.branches b
    JOIN public.project_members pm ON pm.project_id = b.project_id
    WHERE b.id = p_branch_id AND pm.user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  UPDATE public.branches
  SET budget_ht = p_budget_ht
  WHERE id = p_branch_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_branch_budget(uuid, numeric) TO authenticated;

-- Mettre à jour create_branch pour accepter budget_ht
CREATE OR REPLACE FUNCTION public.create_branch(
  p_project_id    uuid,
  p_name          text,
  p_allocated_hours numeric,
  p_assigned_user_id uuid DEFAULT NULL,
  p_color         text DEFAULT NULL,
  p_budget_ht     numeric DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_branch_id uuid;
BEGIN
  IF NOT public.is_project_member(p_project_id) THEN
    RAISE EXCEPTION 'not_authorized';
  END IF;

  INSERT INTO public.branches (project_id, name, allocated_hours, color, budget_ht)
  VALUES (p_project_id, p_name, p_allocated_hours, p_color, p_budget_ht)
  RETURNING id INTO v_branch_id;

  IF p_assigned_user_id IS NOT NULL THEN
    INSERT INTO public.branch_assignments (branch_id, user_id)
    VALUES (v_branch_id, p_assigned_user_id)
    ON CONFLICT DO NOTHING;
  END IF;

  RETURN v_branch_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_branch(uuid, text, numeric, uuid, text, numeric) TO authenticated;
