-- Colonne couleur optionnelle sur les projets et les tâches (hex #RRGGBB)
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS color VARCHAR(7);
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS color VARCHAR(7);
