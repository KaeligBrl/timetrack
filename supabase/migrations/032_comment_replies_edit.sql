-- Commentaires : réponses (un niveau) et modification de ses propres messages
ALTER TABLE public.branch_comments
  ADD COLUMN IF NOT EXISTS parent_id uuid REFERENCES public.branch_comments(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS edited_at timestamptz;

DROP POLICY IF EXISTS "branch_comments: update own" ON public.branch_comments;
CREATE POLICY "branch_comments: update own" ON public.branch_comments FOR UPDATE TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
GRANT UPDATE (body, edited_at) ON public.branch_comments TO authenticated;
