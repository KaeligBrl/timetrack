-- Coffre : la page Identifiants se verrouille. Il faut le mot de passe, Touch ID ou Windows Hello, puis l'accès dure 5 minutes.
-- Seule l'empreinte (sha256) du jeton de déverrouillage est enregistrée : elle ne permet pas d'ouvrir le coffre.
CREATE TABLE IF NOT EXISTS public.vault_unlocks (
  token_hash text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.vault_members(user_id) ON DELETE CASCADE, -- accès retiré = verrouillé tout de suite
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS vault_unlocks_user_idx ON public.vault_unlocks (user_id);
ALTER TABLE public.vault_unlocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vault_unlocks FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.vault_unlocks TO service_role;

-- Défi « unlock » : ouvre la page, n'est lié à aucun identifiant et ne peut donc montrer aucun mot de passe
ALTER TABLE public.vault_challenges ALTER COLUMN credential_id DROP NOT NULL;
ALTER TABLE public.vault_challenges DROP CONSTRAINT IF EXISTS vault_challenges_kind_check;
ALTER TABLE public.vault_challenges ADD CONSTRAINT vault_challenges_kind_check
  CHECK ((kind IN ('client', 'admin') AND credential_id IS NOT NULL) OR (kind = 'unlock' AND credential_id IS NULL));

NOTIFY pgrst, 'reload schema';

-- Doit afficher : verrou_pret = true
SELECT to_regclass('public.vault_unlocks') IS NOT NULL AS verrou_pret;
