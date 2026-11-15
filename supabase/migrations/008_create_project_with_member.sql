-- Allow every authenticated user to choose an existing account when creating a project.
-- Profile data remains unavailable to anonymous visitors.
DROP POLICY IF EXISTS "project creators can read profiles to manage members" ON public.profiles;

CREATE POLICY "authenticated users can read profiles for project creation"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() IS NOT NULL);

-- Create a project and its memberships in one transaction.
-- SECURITY INVOKER keeps the existing RLS rules in force.
CREATE OR REPLACE FUNCTION public.create_project_with_member(
  p_name text,
  p_member_id uuid DEFAULT NULL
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

  INSERT INTO public.projects (name, status, created_by)
  VALUES (trim(p_name), 'active', v_user_id)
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

GRANT EXECUTE ON FUNCTION public.create_project_with_member(text, uuid) TO authenticated;
