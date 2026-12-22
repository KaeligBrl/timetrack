-- Tout membre d'un client peut le modifier (nom, couleur, statut…), pas seulement son créateur.
DROP POLICY IF EXISTS "projects: update by creator" ON public.projects;
DROP POLICY IF EXISTS "projects: update by members" ON public.projects;
CREATE POLICY "projects: update by members"
  ON public.projects FOR UPDATE
  USING (created_by = auth.uid() OR EXISTS (SELECT 1 FROM public.project_members m WHERE m.project_id = id AND m.user_id = auth.uid()))
  WITH CHECK (created_by = auth.uid() OR EXISTS (SELECT 1 FROM public.project_members m WHERE m.project_id = id AND m.user_id = auth.uid()));

SELECT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'projects' AND policyname = 'projects: update by members') AS clients_modifiables;
