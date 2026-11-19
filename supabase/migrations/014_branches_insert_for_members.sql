-- Allow any project member (not just creator) to create branches
DROP POLICY IF EXISTS "Project creator can manage branches" ON public.branches;
DROP POLICY IF EXISTS "Project members can insert branches" ON public.branches;

CREATE POLICY "Project members can insert branches"
  ON public.branches FOR INSERT
  WITH CHECK (
    project_id IN (
      SELECT id FROM public.projects WHERE created_by = auth.uid()
      UNION
      SELECT project_id FROM public.project_members WHERE user_id = auth.uid()
    )
  );

-- Allow project creator (not just members) to select branches
DROP POLICY IF EXISTS "branches: select for project members" ON public.branches;
DROP POLICY IF EXISTS "branches: select for project members or creator" ON public.branches;

CREATE POLICY "branches: select for project members or creator"
  ON public.branches FOR SELECT
  USING (
    project_id IN (
      SELECT id FROM public.projects WHERE created_by = auth.uid()
      UNION
      SELECT project_id FROM public.project_members WHERE user_id = auth.uid()
    )
  );
