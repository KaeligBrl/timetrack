-- Liste des tâches Shebam (module séparé du timer : seul lien = client_id)

CREATE TABLE IF NOT EXISTS public.tasks (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id    uuid REFERENCES public.projects(id) ON DELETE SET NULL,
  subject      text NOT NULL CHECK (length(trim(subject)) > 0),
  status       text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo','in_progress','waiting','done')),
  priority     smallint NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 3),
  due_date     date,
  notes        text,
  created_by   uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz
);
CREATE INDEX IF NOT EXISTS tasks_client_idx ON public.tasks (client_id);

CREATE TABLE IF NOT EXISTS public.task_members (
  task_id uuid NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, user_id)
);
CREATE INDEX IF NOT EXISTS task_members_user_idx ON public.task_members (user_id);

-- updated_at / completed_at
CREATE OR REPLACE FUNCTION public.tasks_touch()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  IF NEW.status = 'done' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'done') THEN
    NEW.completed_at := now();
  ELSIF NEW.status <> 'done' THEN
    NEW.completed_at := NULL;
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS tasks_touch_trg ON public.tasks;
CREATE TRIGGER tasks_touch_trg BEFORE INSERT OR UPDATE ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.tasks_touch();

-- RLS : toute l'équipe (utilisateurs connectés) lit et modifie, comme le Sheet partagé
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "tasks: team" ON public.tasks;
CREATE POLICY "tasks: team" ON public.tasks FOR ALL TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "task_members: team" ON public.task_members;
CREATE POLICY "task_members: team" ON public.task_members FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.tasks, public.task_members TO authenticated;

-- Tous les clients, pour les tâches uniquement (les règles du timer ne changent pas)
CREATE OR REPLACE FUNCTION public.list_all_clients()
RETURNS TABLE (id uuid, name text, color text, status text)
LANGUAGE sql SECURITY DEFINER STABLE SET search_path = public AS $$
  SELECT p.id, p.name, p.color::text, p.status::text FROM public.projects p ORDER BY lower(p.name);
$$;

-- Crée (ou retrouve) un client depuis les tâches, sans membre côté timer
CREATE OR REPLACE FUNCTION public.create_client_for_tasks(p_name text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_allowed'; END IF;
  IF p_name IS NULL OR length(trim(p_name)) = 0 THEN RAISE EXCEPTION 'empty_name'; END IF;
  SELECT id INTO v_id FROM public.projects
   WHERE public.project_slug_base(name) = public.project_slug_base(p_name)
   ORDER BY created_at LIMIT 1;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  INSERT INTO public.projects (name, status, created_by)
  VALUES (trim(p_name), 'active', auth.uid())
  RETURNING id INTO v_id;
  RETURN v_id;
END; $$;

GRANT EXECUTE ON FUNCTION public.list_all_clients() TO authenticated;
GRANT EXECUTE ON FUNCTION public.create_client_for_tasks(text) TO authenticated;
