-- 077 : chrono IA en direct — les membres du client voient les périodes IA en cours.

DROP POLICY IF EXISTS ai_open_member_select ON public.ai_open;
CREATE POLICY ai_open_member_select ON public.ai_open FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.branches b WHERE b.id = ai_open.branch_id AND public.is_project_member(b.project_id)));

SELECT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'ai_open' AND policyname = 'ai_open_member_select') AS migration_077_ok;
