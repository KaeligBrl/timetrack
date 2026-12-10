-- Une seule base clients (public.projects) ; la colonne in_tasks dit si le client
-- apparaît dans la liste des tâches. Évite les doublons entre timer et tâches.
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS in_tasks boolean NOT NULL DEFAULT false;
UPDATE public.projects SET in_tasks = true
 WHERE id IN (SELECT client_id FROM public.tasks WHERE client_id IS NOT NULL);

-- Clients de la liste des tâches uniquement
CREATE OR REPLACE FUNCTION public.list_task_clients()
RETURNS TABLE (id uuid, name text, color text, status text)
LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT p.id, p.name, p.color::text, p.status::text FROM public.projects p
   WHERE p.in_tasks ORDER BY lower(p.name);
$$;
GRANT EXECUTE ON FUNCTION public.list_task_clients() TO authenticated;

-- Ajouter un client aux tâches : réutilise le client existant (même nom), sinon le crée
CREATE OR REPLACE FUNCTION public.create_client_for_tasks(p_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_allowed'; END IF;
  IF p_name IS NULL OR length(trim(p_name)) = 0 THEN RAISE EXCEPTION 'empty_name'; END IF;
  SELECT id INTO v_id FROM public.projects
   WHERE public.project_slug_base(normalize(name, NFC)) = public.project_slug_base(normalize(p_name, NFC))
   ORDER BY created_at LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.projects (name, status, created_by, in_tasks)
    VALUES (trim(p_name), 'active', auth.uid(), true)
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.projects SET in_tasks = true WHERE id = v_id;
  END IF;
  RETURN v_id;
END; $$;
