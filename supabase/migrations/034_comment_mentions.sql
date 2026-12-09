-- Mentions (@Prénom) dans les commentaires : liste des personnes mentionnées
ALTER TABLE public.branch_comments
  ADD COLUMN IF NOT EXISTS mentions uuid[] NOT NULL DEFAULT '{}';
CREATE INDEX IF NOT EXISTS branch_comments_mentions_idx ON public.branch_comments USING gin (mentions);
