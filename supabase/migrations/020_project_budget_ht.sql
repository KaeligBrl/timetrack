-- Add budget_ht (euros HT) to projects table.
-- TTC = budget_ht * 1.20 (taux fixe 20%), calculated at display time.

ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS budget_ht NUMERIC(12, 2);

-- Update create_project_with_member to accept optional budget_ht
CREATE OR REPLACE FUNCTION public.create_project_with_member(
  p_name      text,
  p_member_id uuid    DEFAULT NULL,
  p_budget_ht numeric DEFAULT NULL
)
RETURNS public.projects
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_project public.projects;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;

  IF p_name IS NULL OR length(trim(p_name)) = 0 THEN
    RAISE EXCEPTION 'Le nom du projet est obligatoire.';
  END IF;

  IF p_member_id IS NOT NULL
     AND p_member_id <> v_user_id
     AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_member_id) THEN
    RAISE EXCEPTION 'Utilisateur introuvable.';
  END IF;

  INSERT INTO public.projects (name, status, created_by, budget_ht)
  VALUES (trim(p_name), 'active', v_user_id, p_budget_ht)
  RETURNING * INTO v_project;

  INSERT INTO public.project_members (project_id, user_id)
  VALUES (v_project.id, v_user_id);

  IF p_member_id IS NOT NULL AND p_member_id <> v_user_id THEN
    INSERT INTO public.project_members (project_id, user_id)
    VALUES (v_project.id, p_member_id);
  END IF;

  RETURN v_project;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_project_with_member(text, uuid, numeric) TO authenticated;

-- RPC: update project budget_ht (creator only, via SECURITY DEFINER to bypass RLS)
CREATE OR REPLACE FUNCTION public.update_project_budget(
  p_project_id uuid,
  p_budget_ht  numeric
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  UPDATE public.projects
  SET budget_ht = p_budget_ht
  WHERE id = p_project_id
    AND created_by = auth.uid();

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.update_project_budget(uuid, numeric) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_project_budget(uuid, numeric) TO authenticated;
