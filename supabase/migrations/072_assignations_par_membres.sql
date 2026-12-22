-- Tout membre d'un client peut assigner (ou désassigner) quelqu'un à ses projets, pas seulement son créateur.
DROP POLICY IF EXISTS "branch_assignments: insert by members" ON public.branch_assignments;
CREATE POLICY "branch_assignments: insert by members"
  ON public.branch_assignments FOR INSERT
  WITH CHECK (public.is_project_member((SELECT b.project_id FROM public.branches b WHERE b.id = branch_id)));

DROP POLICY IF EXISTS "branch_assignments: delete by members" ON public.branch_assignments;
CREATE POLICY "branch_assignments: delete by members"
  ON public.branch_assignments FOR DELETE
  USING (public.is_project_member((SELECT b.project_id FROM public.branches b WHERE b.id = branch_id)));

SELECT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'branch_assignments' AND policyname = 'branch_assignments: insert by members') AS assignations_membres;
