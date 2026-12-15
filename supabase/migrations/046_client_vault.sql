-- Coffre des identifiants clients. Indépendant du timer et des tâches (aucune clé étrangère vers eux).
-- Identifiants et mots de passe sont chiffrés par le serveur (AES-256-GCM) ; la clé n'est jamais en base.
-- Aucune de ces tables n'est accessible depuis le navigateur ou l'app : uniquement via /api/vault.

CREATE TABLE IF NOT EXISTS public.vault_members (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  is_manager boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.client_credentials (
  id uuid PRIMARY KEY,
  client_name text NOT NULL,
  label text NOT NULL DEFAULT '',
  login_url text NOT NULL DEFAULT '',
  username_enc text NOT NULL,
  password_enc text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Journal : qui a vu / modifié quoi. Sert aussi à bloquer après trop d'essais de mot de passe.
CREATE TABLE IF NOT EXISTS public.vault_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  target text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vault_log_user_idx ON public.vault_log (user_id, action, created_at DESC);

-- Touch ID (app Mac) : clé publique de chaque Mac, et défis à usage unique
CREATE TABLE IF NOT EXISTS public.vault_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.vault_members(user_id) ON DELETE CASCADE,
  public_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.vault_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id uuid NOT NULL REFERENCES public.vault_devices(id) ON DELETE CASCADE,
  credential_id uuid NOT NULL REFERENCES public.client_credentials(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '2 minutes'
);

-- RLS activée sans aucune règle + droits retirés = accès direct impossible
ALTER TABLE public.vault_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vault_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vault_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vault_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vault_members, public.client_credentials, public.vault_log, public.vault_devices, public.vault_challenges FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.vault_members, public.client_credentials, public.vault_log, public.vault_devices, public.vault_challenges TO service_role;

-- Correctif : la suppression de compte exige maintenant d'être connecté
CREATE OR REPLACE FUNCTION public.admin_delete_user(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'Cannot delete your own account';
  END IF;
  DELETE FROM auth.users WHERE id = p_user_id;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_delete_user(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(uuid) TO authenticated;

-- Premier responsable du coffre (à lancer une fois, avec l'adresse de son compte) :
-- INSERT INTO public.vault_members (user_id, is_manager)
-- SELECT id, true FROM auth.users WHERE lower(email) = lower('ADRESSE_DU_COMPTE')
-- ON CONFLICT (user_id) DO UPDATE SET is_manager = true;
