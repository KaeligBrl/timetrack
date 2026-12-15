-- Coffre : supprime définitivement l'historique des actions et le « nom de l'accès ».
-- Il ne reste qu'un compteur d'essais de mot de passe ratés (blocage après 5 erreurs), vidé au fur et à mesure.
CREATE TABLE IF NOT EXISTS public.vault_attempts (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS vault_attempts_user_idx ON public.vault_attempts (user_id, created_at);
ALTER TABLE public.vault_attempts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vault_attempts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.vault_attempts TO service_role;

DROP TABLE IF EXISTS public.vault_log;
ALTER TABLE public.client_credentials DROP COLUMN IF EXISTS label;

-- Doit afficher : journal_supprime = true, nom_acces_supprime = true
SELECT to_regclass('public.vault_log') IS NULL AS journal_supprime,
  NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'client_credentials' AND column_name = 'label') AS nom_acces_supprime;
