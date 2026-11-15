-- Allow project creators to list registered profiles when managing project members.
-- Existing profile visibility for regular project members remains unchanged.
CREATE POLICY "project creators can read profiles to manage members"
  ON public.profiles FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.projects p
      WHERE p.created_by = auth.uid()
    )
  );
