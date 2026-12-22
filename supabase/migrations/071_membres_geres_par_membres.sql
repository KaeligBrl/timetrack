-- Tout membre d'un client peut y ajouter ou en retirer des membres, pas seulement son créateur.
DROP POLICY IF EXISTS "project_members: insert by creator" ON public.project_members;
DROP POLICY IF EXISTS "project_members: insert by members" ON public.project_members;
CREATE POLICY "project_members: insert by members"
  ON public.project_members FOR INSERT
  WITH CHECK (
    project_id IN (SELECT id FROM public.projects WHERE created_by = auth.uid())
    OR public.is_project_member(project_id)
  );

DROP POLICY IF EXISTS "project_members: delete by creator" ON public.project_members;
DROP POLICY IF EXISTS "project_members: delete by members" ON public.project_members;
CREATE POLICY "project_members: delete by members"
  ON public.project_members FOR DELETE
  USING (
    project_id IN (SELECT id FROM public.projects WHERE created_by = auth.uid())
    OR public.is_project_member(project_id)
  );

SELECT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'project_members' AND policyname = 'project_members: insert by members') AS membres_geres;
