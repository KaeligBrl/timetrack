-- Déco de fête : un seul thème à la fois, et la Nouvelle année en plus.
ALTER TABLE public.team_settings DROP CONSTRAINT IF EXISTS team_settings_festive_check;
ALTER TABLE public.team_settings DROP CONSTRAINT IF EXISTS team_settings_one_theme;
UPDATE public.team_settings SET festive = festive[cardinality(festive):] WHERE cardinality(festive) > 1; -- garde le dernier coché
ALTER TABLE public.team_settings ADD CONSTRAINT team_settings_one_theme
  CHECK (festive <@ ARRAY['noel', 'nouvel_an', 'paques'] AND cardinality(festive) <= 1);

-- Cocher un thème remplace l'autre
CREATE OR REPLACE FUNCTION public.set_festive(p_theme text, p_on boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF public.is_admin() IS NOT TRUE THEN RAISE EXCEPTION 'Réservé aux admins'; END IF;
  UPDATE public.team_settings
     SET festive = CASE WHEN p_on THEN ARRAY[p_theme] ELSE array_remove(festive, p_theme) END
   WHERE id;
END $$;

NOTIFY pgrst, 'reload schema';

-- Doit afficher : un_seul_theme = true
SELECT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'team_settings_one_theme') AS un_seul_theme;
