-- Coffre : historique (qui a consulté ou modifié quoi), lisible par les personnes ayant accès au coffre, via /api/vault.
CREATE TABLE IF NOT EXISTS public.vault_history (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  user_name text NOT NULL, -- gardé même si le compte est supprimé
  action text NOT NULL,
  target text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.vault_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vault_history FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.vault_history TO service_role;

-- Doit afficher : historique_pret = true
SELECT to_regclass('public.vault_history') IS NOT NULL AS historique_pret;
