-- 1) Rôles : seuls les admins créent, suppriment ou débloquent des comptes.
-- 2) Double authentification : si un compte l'a activée, une session sans code est refusée par la base.

-- ── Admins ───────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.team_admins (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.team_admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.team_admins FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.team_admins TO service_role;

-- Premier admin = responsable du coffre
INSERT INTO public.team_admins (user_id) SELECT user_id FROM public.vault_members WHERE is_manager ON CONFLICT DO NOTHING;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.team_admins) THEN RAISE EXCEPTION 'Aucun responsable du coffre trouvé : personne ne serait admin. Rien n''a été modifié.'; END IF;
END $$;

CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.team_admins WHERE user_id = auth.uid());
$$;

-- Liste pour Paramètres › Équipe ; l'état de la double authentification n'est montré qu'aux admins
CREATE OR REPLACE FUNCTION public.team_status() RETURNS TABLE (user_id uuid, is_admin boolean, has_mfa boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p.id, EXISTS (SELECT 1 FROM public.team_admins a WHERE a.user_id = p.id),
    CASE WHEN public.is_admin() THEN EXISTS (SELECT 1 FROM auth.mfa_factors f WHERE f.user_id = p.id AND f.status = 'verified') END
  FROM public.profiles p WHERE auth.uid() IS NOT NULL;
$$;

CREATE OR REPLACE FUNCTION public.set_admin(p_user_id uuid, p_admin boolean) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  LOCK TABLE public.team_admins IN EXCLUSIVE MODE; -- deux admins ne peuvent pas se retirer mutuellement
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Réservé aux admins'; END IF;
  IF p_user_id = auth.uid() THEN RAISE EXCEPTION 'Tu ne peux pas changer ton propre rôle'; END IF;
  IF p_admin THEN INSERT INTO public.team_admins (user_id) VALUES (p_user_id) ON CONFLICT DO NOTHING;
  ELSE DELETE FROM public.team_admins WHERE user_id = p_user_id; END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_user(p_user_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Réservé aux admins'; END IF;
  IF p_user_id = auth.uid() THEN RAISE EXCEPTION 'Cannot delete your own account'; END IF;
  DELETE FROM auth.users WHERE id = p_user_id;
END;
$$;

REVOKE ALL ON FUNCTION public.is_admin(), public.team_status(), public.set_admin(uuid, boolean), public.admin_delete_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin(), public.team_status(), public.set_admin(uuid, boolean), public.admin_delete_user(uuid) TO authenticated, service_role;

-- ── Double authentification ──────────────────────────────────────────────────
-- Vrai si la session est suffisante : code saisi (aal2), ou double authentification non activée.
CREATE OR REPLACE FUNCTION public.mfa_ok() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NULL OR COALESCE(auth.jwt() ->> 'aal', '') = 'aal2'
    OR NOT EXISTS (SELECT 1 FROM auth.mfa_factors WHERE user_id = auth.uid() AND status = 'verified');
$$;
GRANT EXECUTE ON FUNCTION public.mfa_ok() TO anon, authenticated, service_role;

-- Exécuté avant chaque requête à l'API de données (tables et fonctions)
CREATE OR REPLACE FUNCTION public.require_mfa() RETURNS void
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
BEGIN
  IF NOT public.mfa_ok() THEN RAISE EXCEPTION 'mfa_required' USING ERRCODE = '42501', HINT = 'Code de double authentification requis'; END IF;
END;
$$;
GRANT EXECUTE ON FUNCTION public.require_mfa() TO anon, authenticated, service_role;
ALTER ROLE authenticator SET pgrst.db_pre_request = 'public.require_mfa';

-- Le temps réel et les fichiers ne passent pas par cette API : même règle, posée sur les tables
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT p.tablename FROM pg_publication_tables p JOIN pg_class c ON c.relname = p.tablename AND c.relnamespace = 'public'::regnamespace
           WHERE p.pubname = 'supabase_realtime' AND p.schemaname = 'public' AND c.relrowsecurity LOOP
    EXECUTE format('DROP POLICY IF EXISTS mfa_required ON public.%I', t.tablename);
    EXECUTE format('CREATE POLICY mfa_required ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.mfa_ok())) WITH CHECK ((SELECT public.mfa_ok()))', t.tablename);
  END LOOP;
END $$;
DROP POLICY IF EXISTS mfa_required ON storage.objects;
CREATE POLICY mfa_required ON storage.objects AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.mfa_ok())) WITH CHECK ((SELECT public.mfa_ok()));

NOTIFY pgrst, 'reload config';
NOTIFY pgrst, 'reload schema';

-- Doit afficher au moins une ligne : le ou les admins
SELECT u.email AS admin FROM public.team_admins a JOIN auth.users u ON u.id = a.user_id;
