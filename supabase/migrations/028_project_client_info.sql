-- Un projet = un client : la fiche client (TJM, contact) passe sur le projet.

ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS tjm numeric(10, 2);
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS contact_name text;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS contact_email text;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS contact_phone text;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS client_notes text;

-- Reprend les fiches clients déjà saisies sur les projets rattachés.
UPDATE public.projects p
SET tjm           = coalesce(p.tjm, c.tjm),
    contact_name  = coalesce(p.contact_name, c.contact_name),
    contact_email = coalesce(p.contact_email, c.email),
    contact_phone = coalesce(p.contact_phone, c.phone),
    client_notes  = coalesce(p.client_notes, c.notes)
FROM public.clients c
WHERE p.client_id = c.id;

CREATE OR REPLACE FUNCTION public.set_project_client_info(
  p_project_id uuid, p_tjm numeric, p_contact_name text, p_contact_email text, p_contact_phone text, p_notes text
)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.is_project_member(p_project_id) THEN RAISE EXCEPTION 'not_allowed'; END IF;
  UPDATE public.projects
  SET tjm = p_tjm,
      contact_name  = nullif(trim(p_contact_name), ''),
      contact_email = nullif(trim(p_contact_email), ''),
      contact_phone = nullif(trim(p_contact_phone), ''),
      client_notes  = nullif(trim(p_notes), '')
  WHERE id = p_project_id;
END; $$;

REVOKE ALL ON FUNCTION public.set_project_client_info(uuid, numeric, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.set_project_client_info(uuid, numeric, text, text, text, text) TO authenticated;
