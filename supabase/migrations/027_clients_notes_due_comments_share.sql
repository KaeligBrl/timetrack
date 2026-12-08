-- Clients, notes de session, échéances, commentaires de tâche, lien de suivi client.

-- ── Clients ─────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.clients (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name         text NOT NULL,
  contact_name text,
  email        text,
  phone        text,
  tjm          numeric(10, 2),
  notes        text,
  created_by   uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at   timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.clients ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "clients: team read" ON public.clients;
DROP POLICY IF EXISTS "clients: team write" ON public.clients;
CREATE POLICY "clients: team read" ON public.clients FOR SELECT TO authenticated USING (true);
CREATE POLICY "clients: team write" ON public.clients FOR ALL TO authenticated USING (true) WITH CHECK (true);

ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS client_id uuid REFERENCES public.clients(id) ON DELETE SET NULL;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS share_token uuid UNIQUE;

-- ── Échéances & notes ───────────────────────────────────────────────────────
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS due_date date;
ALTER TABLE public.time_entries ADD COLUMN IF NOT EXISTS note text;

-- ── Commentaires de tâche ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.branch_comments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id  uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  body       text NOT NULL CHECK (length(trim(body)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS branch_comments_branch_idx ON public.branch_comments (branch_id, created_at);
ALTER TABLE public.branch_comments ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "branch_comments: members read" ON public.branch_comments;
DROP POLICY IF EXISTS "branch_comments: members insert" ON public.branch_comments;
DROP POLICY IF EXISTS "branch_comments: delete own" ON public.branch_comments;
CREATE POLICY "branch_comments: members read" ON public.branch_comments FOR SELECT TO authenticated
  USING (public.is_project_member((SELECT project_id FROM public.branches b WHERE b.id = branch_id)));
CREATE POLICY "branch_comments: members insert" ON public.branch_comments FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid() AND public.is_project_member((SELECT project_id FROM public.branches b WHERE b.id = branch_id)));
CREATE POLICY "branch_comments: delete own" ON public.branch_comments FOR DELETE TO authenticated
  USING (user_id = auth.uid());

-- ── RPC : réservées aux membres du projet ───────────────────────────────────
CREATE OR REPLACE FUNCTION public.set_project_client(p_project_id uuid, p_client_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_project_member(p_project_id) THEN RAISE EXCEPTION 'not_allowed'; END IF;
  UPDATE public.projects SET client_id = p_client_id WHERE id = p_project_id;
END; $$;

CREATE OR REPLACE FUNCTION public.set_branch_due_date(p_branch_id uuid, p_due_date date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_project_member((SELECT project_id FROM public.branches WHERE id = p_branch_id)) THEN
    RAISE EXCEPTION 'not_allowed';
  END IF;
  UPDATE public.branches SET due_date = p_due_date WHERE id = p_branch_id;
END; $$;

CREATE OR REPLACE FUNCTION public.set_entry_note(p_entry_id uuid, p_note text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.time_entries SET note = nullif(trim(p_note), '')
  WHERE id = p_entry_id AND user_id = auth.uid();
  IF NOT FOUND THEN RAISE EXCEPTION 'not_allowed'; END IF;
END; $$;

-- Active (p_enable = true) ou coupe le lien de suivi ; renvoie le jeton.
CREATE OR REPLACE FUNCTION public.set_project_share(p_project_id uuid, p_enable boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_token uuid;
BEGIN
  IF NOT public.is_project_member(p_project_id) THEN RAISE EXCEPTION 'not_allowed'; END IF;
  IF p_enable THEN
    UPDATE public.projects SET share_token = coalesce(share_token, gen_random_uuid())
    WHERE id = p_project_id RETURNING share_token INTO v_token;
  ELSE
    UPDATE public.projects SET share_token = NULL WHERE id = p_project_id;
  END IF;
  RETURN v_token;
END; $$;

-- Page de suivi publique : avancement uniquement, aucun montant.
CREATE OR REPLACE FUNCTION public.get_shared_project(p_token uuid)
RETURNS json LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT json_build_object(
    'name', p.name,
    'status', p.status,
    'client', (SELECT c.name FROM public.clients c WHERE c.id = p.client_id),
    'branches', coalesce((
      SELECT json_agg(json_build_object(
        'name', b.name,
        'status', b.status,
        'due_date', b.due_date,
        'allocated_hours', b.allocated_hours,
        'logged_seconds', coalesce((SELECT sum(coalesce(t.duration_seconds, extract(epoch FROM (coalesce(t.ended_at, now()) - t.started_at))::int))
                                    FROM public.time_entries t WHERE t.branch_id = b.id), 0)
      ) ORDER BY b.created_at)
      FROM public.branches b WHERE b.project_id = p.id), '[]'::json)
  )
  FROM public.projects p
  WHERE p.share_token = p_token AND p_token IS NOT NULL;
$$;

REVOKE ALL ON FUNCTION public.set_project_client(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_branch_due_date(uuid, date) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_entry_note(uuid, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.set_project_share(uuid, boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_shared_project(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_project_client(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_branch_due_date(uuid, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_entry_note(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_project_share(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_shared_project(uuid) TO anon, authenticated;
