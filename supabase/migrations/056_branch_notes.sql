-- Notes d'un projet : purement informatives, à part des commentaires (rien à traiter, aucune notification)
CREATE TABLE IF NOT EXISTS public.branch_notes (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id  uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  body       text NOT NULL CHECK (length(trim(body)) > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  edited_at  timestamptz
);
CREATE INDEX IF NOT EXISTS branch_notes_branch_idx ON public.branch_notes (branch_id, created_at);
ALTER TABLE public.branch_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "branch_notes: members read" ON public.branch_notes;
DROP POLICY IF EXISTS "branch_notes: members insert" ON public.branch_notes;
DROP POLICY IF EXISTS "branch_notes: update own" ON public.branch_notes;
DROP POLICY IF EXISTS "branch_notes: delete own" ON public.branch_notes;
CREATE POLICY "branch_notes: members read" ON public.branch_notes FOR SELECT TO authenticated
  USING (public.is_project_member((SELECT project_id FROM public.branches b WHERE b.id = branch_id)));
CREATE POLICY "branch_notes: members insert" ON public.branch_notes FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_project_member((SELECT project_id FROM public.branches b WHERE b.id = branch_id)));
CREATE POLICY "branch_notes: update own" ON public.branch_notes FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE POLICY "branch_notes: delete own" ON public.branch_notes FOR DELETE TO authenticated
  USING (user_id = auth.uid());

REVOKE ALL ON public.branch_notes FROM anon, authenticated;
GRANT SELECT, DELETE ON public.branch_notes TO authenticated;
GRANT INSERT (branch_id, body) ON public.branch_notes TO authenticated;
GRANT UPDATE (body, edited_at) ON public.branch_notes TO authenticated;
