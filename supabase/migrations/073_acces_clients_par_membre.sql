-- Paramètres › Équipe : un admin choisit les clients d'un membre (il voit alors tous leurs projets),
-- ou « Tous les clients » : membre de chaque client, y compris ceux créés ensuite.

CREATE TABLE IF NOT EXISTS public.team_all_clients (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.team_all_clients ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.team_all_clients FROM anon, authenticated;

-- Accès d'un membre : { all: bool, clients: [{ id, name, member }] }
CREATE OR REPLACE FUNCTION public.admin_member_access(p_user_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Réservé aux admins'; END IF;
  RETURN jsonb_build_object(
    'all', EXISTS (SELECT 1 FROM public.team_all_clients WHERE user_id = p_user_id),
    'clients', coalesce((SELECT jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name,
        'member', EXISTS (SELECT 1 FROM public.project_members m WHERE m.project_id = p.id AND m.user_id = p_user_id),
        'creator', p.created_by = p_user_id) ORDER BY lower(p.name))
      FROM public.projects p WHERE p.status <> 'archived'), '[]'::jsonb));
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_member_client(p_user_id uuid, p_project_id uuid, p_value boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Réservé aux admins'; END IF;
  IF p_value THEN
    INSERT INTO public.project_members (project_id, user_id) VALUES (p_project_id, p_user_id) ON CONFLICT DO NOTHING;
  ELSE
    IF EXISTS (SELECT 1 FROM public.projects WHERE id = p_project_id AND created_by = p_user_id) THEN
      RAISE EXCEPTION 'Le créateur du client ne peut pas en être retiré.';
    END IF;
    DELETE FROM public.project_members WHERE project_id = p_project_id AND user_id = p_user_id;
    DELETE FROM public.team_all_clients WHERE user_id = p_user_id;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.admin_set_all_clients(p_user_id uuid, p_value boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'Réservé aux admins'; END IF;
  IF p_value THEN
    INSERT INTO public.team_all_clients (user_id) VALUES (p_user_id) ON CONFLICT DO NOTHING;
    INSERT INTO public.project_members (project_id, user_id)
      SELECT id, p_user_id FROM public.projects WHERE status <> 'archived' ON CONFLICT DO NOTHING;
  ELSE
    DELETE FROM public.team_all_clients WHERE user_id = p_user_id;
  END IF;
END $$;

-- Nouveau client : les membres « Tous les clients » y sont ajoutés automatiquement.
CREATE OR REPLACE FUNCTION public.projects_add_all_clients_members()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.project_members (project_id, user_id)
    SELECT NEW.id, t.user_id FROM public.team_all_clients t ON CONFLICT DO NOTHING;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS projects_add_all_clients_members ON public.projects;
CREATE TRIGGER projects_add_all_clients_members AFTER INSERT ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.projects_add_all_clients_members();

REVOKE ALL ON FUNCTION public.admin_member_access(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_member_client(uuid, uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_set_all_clients(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_member_access(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_member_client(uuid, uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_all_clients(uuid, boolean) TO authenticated;

SELECT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'projects_add_all_clients_members') AS acces_clients_pret;
