-- Créer un client dont un homonyme existe mais qui est caché pour toi (archivé, ou tu n'en es pas membre) :
-- au lieu de refuser, on te rajoute comme membre et on le réactive. Renvoie son id, ou NULL s'il n'existe pas.
-- Si tu le vois déjà (membre + actif), le refus « existe déjà » reste.

CREATE OR REPLACE FUNCTION public.claim_homonym_client(p_name text, p_member_ids uuid[] DEFAULT '{}')
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_id uuid; v_name text; v_status text; v_member boolean;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF public.client_key(p_name) = '' THEN RETURN NULL; END IF;
  SELECT p.id, p.name, p.status::text INTO v_id, v_name, v_status FROM public.projects p
   WHERE public.client_key(p.name) = public.client_key(p_name) ORDER BY p.created_at LIMIT 1;
  IF v_id IS NULL THEN RETURN NULL; END IF;
  v_member := EXISTS (SELECT 1 FROM public.project_members WHERE project_id = v_id AND user_id = v_uid);
  IF v_member AND v_status = 'active' THEN
    RAISE EXCEPTION 'Le client « % » existe déjà (même nom à la ponctuation près).', v_name USING ERRCODE = 'P0001';
  END IF;
  INSERT INTO public.project_members (project_id, user_id)
  SELECT v_id, u FROM unnest(array_append(coalesce(p_member_ids, '{}'), v_uid)) u
   WHERE EXISTS (SELECT 1 FROM public.profiles pr WHERE pr.id = u)
  ON CONFLICT DO NOTHING;
  UPDATE public.projects SET status = 'active' WHERE id = v_id AND status <> 'active';
  RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION public.claim_homonym_client(text, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_homonym_client(text, uuid[]) TO authenticated;

SELECT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'claim_homonym_client') AS reprise_homonyme;
