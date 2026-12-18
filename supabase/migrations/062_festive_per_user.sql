-- Déco de fête : choix personnel, en plus du réglage d'équipe (admin)
-- 'team' = comme l'équipe, 'none' = aucune, sinon un thème précis
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS festive_pref text NOT NULL DEFAULT 'team';

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_festive_pref_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_festive_pref_check
  CHECK (festive_pref IN ('team', 'none', 'noel', 'nouvel_an', 'paques'));

SELECT EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'festive_pref'
) AS deco_perso_prete;
