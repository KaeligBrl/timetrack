-- Temps alloué au total ou par mois (missions récurrentes)
ALTER TABLE public.branches
  ADD COLUMN IF NOT EXISTS allocation_period text NOT NULL DEFAULT 'total'
  CHECK (allocation_period IN ('total', 'monthly'));
