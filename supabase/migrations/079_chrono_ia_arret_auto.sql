-- 079 : arrêt automatique du chrono IA si Claude ne donne plus signe de vie.
-- Chaque appel « démarrer » sert de signe de vie. Après 15 min sans nouvelles,
-- la période est close à la dernière activité + 1 min (pas au moment du constat).

ALTER TABLE public.ai_open ADD COLUMN IF NOT EXISTS last_seen timestamptz NOT NULL DEFAULT now();

CREATE OR REPLACE FUNCTION public.ai_close_stale(p_user uuid DEFAULT NULL, p_branch uuid DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o record; v_end timestamptz; v_secs integer; n integer := 0;
BEGIN
  FOR o IN DELETE FROM public.ai_open
            WHERE last_seen < now() - interval '15 minutes'
              AND (p_user IS NULL OR user_id = p_user)
              AND (p_branch IS NULL OR branch_id = p_branch)
           RETURNING user_id, branch_id, since, last_seen LOOP
    v_end := least(o.last_seen + interval '1 minute', now());
    v_secs := EXTRACT(EPOCH FROM (v_end - o.since))::integer;
    IF v_secs >= 1 AND v_secs <= 8 * 3600 THEN
      INSERT INTO public.ai_entries (branch_id, user_id, started_at, ended_at, duration_seconds)
      VALUES (o.branch_id, o.user_id, o.since, v_end, v_secs);
      n := n + 1;
    END IF;
  END LOOP;
  RETURN n;
END $$;
REVOKE EXECUTE ON FUNCTION public.ai_close_stale(uuid, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.ai_site_timer(p_token text, p_action text, p_site text DEFAULT NULL)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE v_uid uuid; v_branch uuid; o record; v_secs integer; n integer := 0;
BEGIN
  SELECT user_id INTO v_uid FROM public.ai_keys
   WHERE token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
  IF v_uid IS NULL THEN RAISE EXCEPTION 'clé inconnue'; END IF;
  UPDATE public.ai_keys SET last_seen_at = now() WHERE user_id = v_uid;
  PERFORM public.ai_close_stale(v_uid, NULL);

  IF p_action = 'start' THEN
    SELECT b.id INTO v_branch FROM public.branches b
      JOIN public.branch_assignments a ON a.branch_id = b.id AND a.user_id = v_uid
     WHERE b.ai_site = public.site_host(p_site) AND b.status = 'active'
     ORDER BY b.created_at DESC LIMIT 1;
    IF v_branch IS NULL THEN RETURN 'aucune tâche'; END IF;
    INSERT INTO public.ai_open (user_id, branch_id) VALUES (v_uid, v_branch)
    ON CONFLICT (user_id, branch_id) DO UPDATE SET last_seen = now();
    RETURN 'started';
  ELSIF p_action = 'stop' THEN
    FOR o IN DELETE FROM public.ai_open WHERE user_id = v_uid RETURNING branch_id, since LOOP
      v_secs := EXTRACT(EPOCH FROM (now() - o.since))::integer;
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

-- Chrono en direct : clôt les périodes abandonnées de la tâche puis renvoie le début de celle en cours.
CREATE OR REPLACE FUNCTION public.ai_live(p_branch_id uuid)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_pid uuid;
BEGIN
  SELECT project_id INTO v_pid FROM public.branches WHERE id = p_branch_id;
  IF v_pid IS NULL OR NOT public.is_project_member(v_pid) THEN RETURN NULL; END IF;
  PERFORM public.ai_close_stale(NULL, p_branch_id);
  RETURN (SELECT min(since) FROM public.ai_open WHERE branch_id = p_branch_id);
END $$;
REVOKE EXECUTE ON FUNCTION public.ai_live(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ai_live(uuid) TO authenticated;

SELECT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'ai_live')
   AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_open' AND column_name = 'last_seen')
   AS migration_079_ok;
