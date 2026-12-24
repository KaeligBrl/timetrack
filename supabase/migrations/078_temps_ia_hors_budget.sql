-- 078 : le temps IA ne compte plus dans le budget ni dans les heures.
-- Il part dans sa propre table ; time_entries ne garde que le temps humain.

CREATE TABLE IF NOT EXISTS public.ai_entries (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id         uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  user_id           uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  started_at        timestamptz NOT NULL,
  ended_at          timestamptz NOT NULL,
  duration_seconds  integer NOT NULL CHECK (duration_seconds > 0),
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_entries_branch_idx ON public.ai_entries (branch_id);
ALTER TABLE public.ai_entries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ai_entries_member_select ON public.ai_entries;
CREATE POLICY ai_entries_member_select ON public.ai_entries FOR SELECT
  USING (EXISTS (SELECT 1 FROM public.branches b WHERE b.id = ai_entries.branch_id AND public.is_project_member(b.project_id)));

-- Déplace le temps IA déjà enregistré.
INSERT INTO public.ai_entries (branch_id, user_id, started_at, ended_at, duration_seconds, created_at)
SELECT branch_id, user_id, started_at, ended_at, duration_seconds, created_at
  FROM public.time_entries WHERE is_ai AND ended_at IS NOT NULL AND duration_seconds > 0;
DELETE FROM public.time_entries WHERE is_ai;

-- Le chrono IA enregistre désormais dans ai_entries.
CREATE OR REPLACE FUNCTION public.ai_site_timer(p_token text, p_action text, p_site text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE v_uid uuid; v_branch uuid; o record; v_secs integer; n integer := 0;
BEGIN
  SELECT user_id INTO v_uid FROM public.ai_keys
   WHERE token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
  IF v_uid IS NULL THEN RAISE EXCEPTION 'clé inconnue'; END IF;
  UPDATE public.ai_keys SET last_seen_at = now() WHERE user_id = v_uid;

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
        INSERT INTO public.ai_entries (branch_id, user_id, started_at, ended_at, duration_seconds)
        VALUES (o.branch_id, v_uid, o.since, now(), v_secs);
        n := n + 1;
      END IF;
    END LOOP;
    RETURN 'saved ' || n;
  END IF;
  RAISE EXCEPTION 'action inconnue';
END $$;
REVOKE EXECUTE ON FUNCTION public.ai_site_timer(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ai_site_timer(text, text, text) TO anon, authenticated;

SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'ai_entries')
   AND NOT EXISTS (SELECT 1 FROM public.time_entries WHERE is_ai)
   AS migration_078_ok;
