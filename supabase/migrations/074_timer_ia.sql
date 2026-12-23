-- 074 : chrono « Temps passé par l'IA » piloté par les hooks Claude Code.
-- Une tâche est reliée à un dossier via une clé secrète (stockée hachée).
-- Les entrées IA sont insérées déjà terminées (is_ai = true) : elles ne
-- gênent jamais le chrono de la personne et comptent dans le total.

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

ALTER TABLE public.time_entries ADD COLUMN IF NOT EXISTS is_ai boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.ai_links (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  branch_id      uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  token_hash     text NOT NULL UNIQUE,
  open_since     timestamptz,
  last_used_at   timestamptz,
  created_at     timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.ai_links ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ai_links_own_select ON public.ai_links;
CREATE POLICY ai_links_own_select ON public.ai_links FOR SELECT USING (user_id = auth.uid());
DROP POLICY IF EXISTS ai_links_own_delete ON public.ai_links;
CREATE POLICY ai_links_own_delete ON public.ai_links FOR DELETE USING (user_id = auth.uid());

-- Crée un lien pour une tâche où l'on est assigné ; renvoie la clé UNE seule fois.
CREATE OR REPLACE FUNCTION public.create_ai_link(p_branch_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE v_uid uuid := auth.uid(); v_token text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'non connecté'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.branch_assignments WHERE branch_id = p_branch_id AND user_id = v_uid) THEN
    RAISE EXCEPTION 'Tu dois être assigné à ce projet.';
  END IF;
  v_token := 'shia_' || encode(gen_random_bytes(24), 'hex');
  INSERT INTO public.ai_links (user_id, branch_id, token_hash)
  VALUES (v_uid, p_branch_id, encode(digest(v_token, 'sha256'), 'hex'));
  RETURN v_token;
END $$;
REVOKE EXECUTE ON FUNCTION public.create_ai_link(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_ai_link(uuid) TO authenticated;

-- Appelé par les hooks : 'start' ouvre une période, 'stop' l'enregistre.
CREATE OR REPLACE FUNCTION public.ai_timer(p_token text, p_action text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE l public.ai_links; v_secs integer;
BEGIN
  SELECT * INTO l FROM public.ai_links
   WHERE token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex') FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'clé inconnue'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.branch_assignments WHERE branch_id = l.branch_id AND user_id = l.user_id) THEN
    RAISE EXCEPTION 'plus assigné';
  END IF;

  IF p_action = 'start' THEN
    UPDATE public.ai_links SET open_since = coalesce(open_since, now()), last_used_at = now() WHERE id = l.id;
    RETURN 'started';
  ELSIF p_action = 'stop' THEN
    IF l.open_since IS NULL THEN RETURN 'idle'; END IF;
    v_secs := EXTRACT(EPOCH FROM (now() - l.open_since))::integer;
    UPDATE public.ai_links SET open_since = NULL, last_used_at = now() WHERE id = l.id;
    -- Période absurde (session oubliée > 8 h) : ignorée.
    IF v_secs < 1 OR v_secs > 8 * 3600 THEN RETURN 'skipped'; END IF;
    INSERT INTO public.time_entries (branch_id, user_id, started_at, ended_at, duration_seconds, is_ai)
    VALUES (l.branch_id, l.user_id, l.open_since, now(), v_secs, true);
    RETURN 'saved';
  END IF;
  RAISE EXCEPTION 'action inconnue';
END $$;
REVOKE EXECUTE ON FUNCTION public.ai_timer(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ai_timer(text, text) TO anon, authenticated;

-- La saisie manuelle ignore le temps IA (il tourne en parallèle du tien).
CREATE OR REPLACE FUNCTION public.create_manual_time_entry(
  p_branch_id uuid,
  p_started_at timestamptz,
  p_ended_at timestamptz
)
RETURNS SETOF public.time_entries
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_duration integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF p_started_at IS NULL OR p_ended_at IS NULL OR p_ended_at <= p_started_at THEN
    RAISE EXCEPTION 'invalid_time_range';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.branch_assignments
    WHERE branch_id = p_branch_id AND user_id = v_uid
  ) THEN
    RAISE EXCEPTION 'not_assigned';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.time_entries
    WHERE user_id = v_uid
      AND started_at < p_ended_at
      AND COALESCE(ended_at, 'infinity'::timestamptz) > p_started_at
      AND NOT is_ai
  ) THEN
    RAISE EXCEPTION 'time_overlap';
  END IF;

  v_duration := FLOOR(EXTRACT(EPOCH FROM (p_ended_at - p_started_at)))::integer;
  IF v_duration < 1 THEN
    RAISE EXCEPTION 'invalid_time_range';
  END IF;

  RETURN QUERY
  INSERT INTO public.time_entries (
    branch_id, user_id, started_at, ended_at, duration_seconds
  )
  VALUES (
    p_branch_id, v_uid, p_started_at, p_ended_at, v_duration
  )
  RETURNING *;
END;
$$;


SELECT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'ai_timer')
   AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'time_entries' AND column_name = 'is_ai')
   AS migration_074_ok;
