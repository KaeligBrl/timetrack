-- 076 : témoin « connecteur Sheb'app bien branché dans Claude ».

ALTER TABLE public.ai_keys ADD COLUMN IF NOT EXISTS last_seen_at timestamptz;

-- Appelé par le connecteur à chaque connexion de Claude (clé seule).
CREATE OR REPLACE FUNCTION public.ai_ping(p_token text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
BEGIN
  UPDATE public.ai_keys SET last_seen_at = now()
   WHERE token_hash = encode(digest(coalesce(p_token, ''), 'sha256'), 'hex');
  RETURN FOUND;
END $$;
REVOKE EXECUTE ON FUNCTION public.ai_ping(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ai_ping(text) TO anon, authenticated;

-- Mon statut : a-t-on une clé, quand Claude s'est connecté pour la dernière fois.
CREATE OR REPLACE FUNCTION public.my_ai_status()
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'has_key', EXISTS (SELECT 1 FROM public.ai_keys WHERE user_id = auth.uid()),
    'created_at', (SELECT created_at FROM public.ai_keys WHERE user_id = auth.uid()),
    'last_seen_at', (SELECT last_seen_at FROM public.ai_keys WHERE user_id = auth.uid())
  )
$$;
REVOKE EXECUTE ON FUNCTION public.my_ai_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_ai_status() TO authenticated;

-- Nouvelle clé = pas encore connectée.
CREATE OR REPLACE FUNCTION public.create_ai_key()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, extensions AS $$
DECLARE v_uid uuid := auth.uid(); v_token text;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'non connecté'; END IF;
  v_token := 'shia_' || encode(gen_random_bytes(24), 'hex');
  INSERT INTO public.ai_keys (user_id, token_hash) VALUES (v_uid, encode(digest(v_token, 'sha256'), 'hex'))
  ON CONFLICT (user_id) DO UPDATE SET token_hash = excluded.token_hash, created_at = now(), last_seen_at = NULL;
  RETURN v_token;
END $$;
REVOKE EXECUTE ON FUNCTION public.create_ai_key() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_ai_key() TO authenticated;

-- Déconnecter : supprime ma clé (le connecteur ne marche plus) et les chronos IA en cours.
CREATE OR REPLACE FUNCTION public.revoke_ai_key()
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  DELETE FROM public.ai_open WHERE user_id = auth.uid();
  DELETE FROM public.ai_keys WHERE user_id = auth.uid();
  RETURN FOUND;
END $$;
REVOKE EXECUTE ON FUNCTION public.revoke_ai_key() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.revoke_ai_key() TO authenticated;

SELECT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'my_ai_status')
   AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'ai_keys' AND column_name = 'last_seen_at')
   AS migration_076_ok;
