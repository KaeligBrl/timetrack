-- 075 : le chrono IA suit le site WordPress (WP Vibe), plus besoin de dossier.
-- Une clé personnelle (hachée) + l'adresse du site sur chaque tâche.
-- Remplace le lien par dossier de la 074 (jamais utilisé).

DROP FUNCTION IF EXISTS public.ai_timer(text, text);
DROP FUNCTION IF EXISTS public.create_ai_link(uuid);
DROP TABLE IF EXISTS public.ai_links;

-- « https://www.Client.fr/page » → « client.fr »
CREATE OR REPLACE FUNCTION public.site_host(p text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT nullif(split_part(split_part(regexp_replace(regexp_replace(lower(trim(coalesce(p, ''))), '^[a-z]+://', ''), '^www\.', ''), '/', 1), ':', 1), '')
$$;

ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS ai_site text;
CREATE INDEX IF NOT EXISTS branches_ai_site_idx ON public.branches (ai_site) WHERE ai_site IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.ai_keys (
  user_id     uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  token_hash  text NOT NULL UNIQUE,
  created_at  timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ai_keys ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ai_keys_own_select ON public.ai_keys;
CREATE POLICY ai_keys_own_select ON public.ai_keys FOR SELECT USING (user_id = auth.uid());

-- Périodes IA en cours (une par tâche et par personne).
CREATE TABLE IF NOT EXISTS public.ai_open (
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  branch_id  uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  since      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, branch_id)
);
ALTER TABLE public.ai_open ENABLE ROW LEVEL SECURITY;

-- Crée (ou remplace) ma clé ; elle n'est renvoyée qu'une fois.
CREATE OR REPLACE FUNCTION public.create_ai_key()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE v_uid uuid := auth.uid(); v_token text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'non connecté'; END IF;
  v_token := 'shia_' || encode(gen_random_bytes(24), 'hex');
  INSERT INTO public.ai_keys (user_id, token_hash) VALUES (v_uid, encode(digest(v_token, 'sha256'), 'hex'))
  ON CONFLICT (user_id) DO UPDATE SET token_hash = excluded.token_hash, created_at = now();
  RETURN v_token;
END $$;
REVOKE EXECUTE ON FUNCTION public.create_ai_key() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_ai_key() TO authenticated;

-- Relie une tâche à un site (membre du client).
CREATE OR REPLACE FUNCTION public.set_branch_ai_site(p_branch_id uuid, p_site text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_pid uuid; v_host text := public.site_host(p_site);
BEGIN
  SELECT project_id INTO v_pid FROM public.branches WHERE id = p_branch_id;
  IF v_pid IS NULL OR NOT public.is_project_member(v_pid) THEN RAISE EXCEPTION 'Accès refusé.'; END IF;
  UPDATE public.branches SET ai_site = v_host WHERE id = p_branch_id;
  RETURN v_host;
END $$;
REVOKE EXECUTE ON FUNCTION public.set_branch_ai_site(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_branch_ai_site(uuid, text) TO authenticated;

-- Appelé par le hook Claude Code : 'start' avec le site visé par WP Vibe, 'stop' à la fin.
CREATE OR REPLACE FUNCTION public.ai_site_timer(p_token text, p_action text, p_site text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE v_uid uuid; v_branch uuid; o record; v_secs integer; n integer := 0;
BEGIN
  SELECT user_id INTO v_uid FROM public.ai_keys
   WHERE token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
  IF v_uid IS NULL THEN RAISE EXCEPTION 'clé inconnue'; END IF;

  IF p_action = 'start' THEN
    SELECT b.id INTO v_branch FROM public.branches b
      JOIN public.branch_assignments a ON a.branch_id = b.id AND a.user_id = v_uid
     WHERE b.ai_site = public.site_host(p_site) AND b.status = 'active'
     ORDER BY b.created_at DESC LIMIT 1;
    IF v_branch IS NULL THEN RETURN 'aucune tâche'; END IF;
    INSERT INTO public.ai_open (user_id, branch_id) VALUES (v_uid, v_branch) ON CONFLICT DO NOTHING;
    RETURN 'started';
  ELSIF p_action = 'stop' THEN
    FOR o IN DELETE FROM public.ai_open WHERE user_id = v_uid RETURNING branch_id, since LOOP
      v_secs := EXTRACT(EPOCH FROM (now() - o.since))::integer;
      -- Période absurde (session oubliée > 8 h) : ignorée.
      IF v_secs >= 1 AND v_secs <= 8 * 3600 THEN
        INSERT INTO public.time_entries (branch_id, user_id, started_at, ended_at, duration_seconds, is_ai)
        VALUES (o.branch_id, v_uid, o.since, now(), v_secs, true);
        n := n + 1;
      END IF;
    END LOOP;
    RETURN 'saved ' || n;
  END IF;
  RAISE EXCEPTION 'action inconnue';
END $$;
REVOKE EXECUTE ON FUNCTION public.ai_site_timer(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ai_site_timer(text, text, text) TO anon, authenticated;

SELECT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'ai_site_timer')
   AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'branches' AND column_name = 'ai_site')
   AS migration_075_ok;
