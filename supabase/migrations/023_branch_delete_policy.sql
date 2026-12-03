-- Permet au créateur du projet de supprimer ses tâches (branches)
CREATE POLICY "branches: delete by project creator"
  ON public.branches FOR DELETE
  USING (
    project_id IN (
      SELECT id FROM public.projects WHERE created_by = auth.uid()
    )
  );
