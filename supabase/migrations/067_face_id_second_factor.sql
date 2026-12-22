-- Face ID / Touch ID / Windows Hello comptent comme double authentification.
-- Après une vérification réussie de la clé de l'appareil (serveur, /api/passkey), la session est notée ici :
-- elle vaut alors un code à 6 chiffres saisi. Table inaccessible depuis le navigateur (service seulement).
CREATE TABLE IF NOT EXISTS public.device_verified_sessions (
  session_id uuid PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.device_verified_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.device_verified_sessions FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.mfa_ok() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT auth.uid() IS NULL OR COALESCE(auth.jwt() ->> 'aal', '') = 'aal2'
    OR NOT EXISTS (SELECT 1 FROM auth.mfa_factors WHERE user_id = auth.uid() AND status = 'verified')
    OR EXISTS (SELECT 1 FROM public.device_verified_sessions d
                WHERE d.user_id = auth.uid() AND d.session_id::text = auth.jwt() ->> 'session_id'
                  AND EXISTS (SELECT 1 FROM auth.sessions s WHERE s.id = d.session_id));
$$;
GRANT EXECUTE ON FUNCTION public.mfa_ok() TO anon, authenticated, service_role;

-- Ménage : sessions terminées
DELETE FROM public.device_verified_sessions d WHERE NOT EXISTS (SELECT 1 FROM auth.sessions s WHERE s.id = d.session_id);

SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'device_verified_sessions') AS face_id_pret;
