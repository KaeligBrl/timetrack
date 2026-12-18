-- Déco de fête : deux thèmes en plus, Galette des rois et Été
ALTER TABLE public.team_settings DROP CONSTRAINT IF EXISTS team_settings_one_theme;
ALTER TABLE public.team_settings ADD CONSTRAINT team_settings_one_theme
  CHECK (festive <@ ARRAY['noel', 'nouvel_an', 'paques', 'galette', 'ete'] AND cardinality(festive) <= 1);

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_festive_pref_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_festive_pref_check
  CHECK (festive_pref IN ('team', 'none', 'noel', 'nouvel_an', 'paques', 'galette', 'ete'));

-- Doit afficher : nouveaux_themes = true
SELECT pg_get_constraintdef(oid) LIKE '%galette%' AS nouveaux_themes
FROM pg_constraint WHERE conname = 'profiles_festive_pref_check';
