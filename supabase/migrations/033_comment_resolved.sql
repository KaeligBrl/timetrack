-- Commentaires « traités » (action faite) : n'importe quel membre du client peut cocher / décocher
ALTER TABLE public.branch_comments
  ADD COLUMN IF NOT EXISTS resolved_at timestamptz,
  ADD COLUMN IF NOT EXISTS resolved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.set_comment_resolved(p_comment_id uuid, p_resolved boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_project uuid;
BEGIN
  SELECT b.project_id INTO v_project
    FROM public.branch_comments c JOIN public.branches b ON b.id = c.branch_id
   WHERE c.id = p_comment_id;
  IF v_project IS NULL OR NOT public.is_project_member(v_project) THEN RAISE EXCEPTION 'not_allowed'; END IF;
  UPDATE public.branch_comments
     SET resolved_at = CASE WHEN p_resolved THEN now() END,
         resolved_by = CASE WHEN p_resolved THEN auth.uid() END
   WHERE id = p_comment_id;
END; $$;

GRANT EXECUTE ON FUNCTION public.set_comment_resolved(uuid, boolean) TO authenticated;
