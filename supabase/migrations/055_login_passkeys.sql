-- Connexion au site avec Touch ID ou Windows Hello. Seule la clé publique est enregistrée : elle ne permet pas de se connecter.
-- Aucune de ces tables n'est accessible depuis le navigateur : uniquement via /api/passkey.
CREATE TABLE IF NOT EXISTS public.login_passkeys (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  credential_id text NOT NULL UNIQUE,
  public_key    text NOT NULL,
  label         text NOT NULL DEFAULT '',
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_used_at  timestamptz
);
CREATE INDEX IF NOT EXISTS login_passkeys_user_idx ON public.login_passkeys (user_id);
-- Défis à usage unique
CREATE TABLE IF NOT EXISTS public.login_challenges (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  passkey_id uuid NOT NULL REFERENCES public.login_passkeys(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '2 minutes'
);
CREATE INDEX IF NOT EXISTS login_challenges_passkey_idx ON public.login_challenges (passkey_id);

-- RLS activée sans aucune règle + droits retirés = accès direct impossible
ALTER TABLE public.login_passkeys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.login_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.login_passkeys, public.login_challenges FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.login_passkeys, public.login_challenges TO service_role;

-- Mot de passe changé (volé, oublié…) : tous les appareils doivent être réactivés
CREATE OR REPLACE FUNCTION public.clear_login_passkeys() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  DELETE FROM public.login_passkeys WHERE user_id = NEW.id;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.clear_login_passkeys() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS clear_login_passkeys_trg ON auth.users;
CREATE TRIGGER clear_login_passkeys_trg AFTER UPDATE OF encrypted_password ON auth.users
  FOR EACH ROW WHEN (OLD.encrypted_password IS DISTINCT FROM NEW.encrypted_password) EXECUTE FUNCTION public.clear_login_passkeys();

NOTIFY pgrst, 'reload schema';
