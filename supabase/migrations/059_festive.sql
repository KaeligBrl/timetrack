-- Déco de fête (Noël, Pâques), commune à toute l'équipe : une seule ligne, modifiable par les admins.
CREATE TABLE IF NOT EXISTS public.team_settings (
  id      boolean PRIMARY KEY DEFAULT true CHECK (id),
  festive text[] NOT NULL DEFAULT '{}' CHECK (festive <@ ARRAY['noel', 'paques'])
);
INSERT INTO public.team_settings (id) VALUES (true) ON CONFLICT DO NOTHING;

ALTER TABLE public.team_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.team_settings FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.team_settings TO authenticated;
DROP POLICY IF EXISTS "team_settings: team read" ON public.team_settings;
CREATE POLICY "team_settings: team read" ON public.team_settings FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS mfa_required ON public.team_settings;
CREATE POLICY mfa_required ON public.team_settings AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.mfa_ok())) WITH CHECK ((SELECT public.mfa_ok()));

-- Coche ou décoche un seul thème : deux admins en même temps ne s'écrasent pas
CREATE OR REPLACE FUNCTION public.set_festive(p_theme text, p_on boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF public.is_admin() IS NOT TRUE THEN RAISE EXCEPTION 'Réservé aux admins'; END IF;
  UPDATE public.team_settings
     SET festive = CASE WHEN p_on THEN array_append(array_remove(festive, p_theme), p_theme) ELSE array_remove(festive, p_theme) END
   WHERE id;
END $$;
REVOKE ALL ON FUNCTION public.set_festive(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_festive(text, boolean) TO authenticated;

-- En direct chez les collègues
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'team_settings') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.team_settings;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';

-- Doit afficher : deco_prete = true
SELECT count(*) = 1 AS deco_prete FROM public.team_settings;
