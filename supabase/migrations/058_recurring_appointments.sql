-- Rendez-vous qui se répètent le même jour : toutes les N semaines (vide = une seule fois).
-- La date enregistrée est le point de départ ; le site et l'app affichent toujours la prochaine.
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS repeat_weeks smallint CHECK (repeat_weeks IN (1, 2));
-- En pause (vacances…) : gardé dans la liste, grisé, jusqu'à ce qu'on le reprenne
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS paused boolean NOT NULL DEFAULT false;

NOTIFY pgrst, 'reload schema';

-- Doit afficher : repetition_prete = true
SELECT count(*) = 2  AS repetition_prete
  FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'appointments' AND column_name IN ('repeat_weeks', 'paused');
