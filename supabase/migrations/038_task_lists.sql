-- Listes modifiables de la liste des tâches : états, prios, clients (toute l'équipe).

-- États ('done' = Terminé : renommable, non supprimable)
CREATE TABLE IF NOT EXISTS public.task_statuses (
  key      text PRIMARY KEY DEFAULT gen_random_uuid()::text,
  label    text NOT NULL CHECK (length(trim(label)) > 0),
  color    text NOT NULL DEFAULT '#94a3b8',
  position int  NOT NULL DEFAULT 0
);
INSERT INTO public.task_statuses (key, label, color, position) VALUES
  ('todo', 'À faire', '#94a3b8', 1),
  ('in_progress', 'En cours', '#eab308', 2),
  ('waiting', 'Attente retour', '#ea580c', 3),
  ('done', 'Terminé', '#16a34a', 99)
ON CONFLICT (key) DO NOTHING;

-- Prios (ordre de tri = value)
CREATE TABLE IF NOT EXISTS public.task_priorities (
  value smallint PRIMARY KEY,
  label text NOT NULL CHECK (length(trim(label)) > 0),
  color text NOT NULL DEFAULT '#94a3b8'
);
INSERT INTO public.task_priorities (value, label, color) VALUES
  (1, 'P1', '#dc2626'), (2, 'P2', '#ea580c'), (3, 'P3', '#94a3b8')
ON CONFLICT (value) DO NOTHING;

-- Clients des tâches
CREATE TABLE IF NOT EXISTS public.task_clients (
  id    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name  text NOT NULL CHECK (length(trim(name)) > 0),
  color text
);
CREATE UNIQUE INDEX IF NOT EXISTS task_clients_name_uq ON public.task_clients (lower(trim(name)));
INSERT INTO public.task_clients (name)
SELECT DISTINCT ON (lower(trim(client))) trim(client) FROM public.tasks
 WHERE client IS NOT NULL AND length(trim(client)) > 0
ON CONFLICT DO NOTHING;

-- Les tâches pointent vers ces listes
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_status_check;
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_priority_check;
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_status_fk;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_status_fk FOREIGN KEY (status) REFERENCES public.task_statuses(key) ON UPDATE CASCADE;
ALTER TABLE public.tasks DROP CONSTRAINT IF EXISTS tasks_priority_fk;
ALTER TABLE public.tasks ADD CONSTRAINT tasks_priority_fk FOREIGN KEY (priority) REFERENCES public.task_priorities(value) ON UPDATE CASCADE;

-- Un client saisi sur une tâche est ajouté à la liste s'il n'y est pas
CREATE OR REPLACE FUNCTION public.tasks_client_to_list()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.client IS NOT NULL AND length(trim(NEW.client)) > 0 THEN
    NEW.client := trim(NEW.client);
    INSERT INTO public.task_clients (name) VALUES (NEW.client) ON CONFLICT DO NOTHING;
  ELSE
    NEW.client := NULL;
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS tasks_client_to_list_trg ON public.tasks;
CREATE TRIGGER tasks_client_to_list_trg BEFORE INSERT OR UPDATE OF client ON public.tasks
  FOR EACH ROW EXECUTE FUNCTION public.tasks_client_to_list();

-- Renommer un client renomme aussi ses tâches
CREATE OR REPLACE FUNCTION public.task_clients_rename()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.name IS DISTINCT FROM OLD.name THEN
    UPDATE public.tasks SET client = trim(NEW.name) WHERE lower(trim(client)) = lower(trim(OLD.name));
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS task_clients_rename_trg ON public.task_clients;
CREATE TRIGGER task_clients_rename_trg AFTER UPDATE OF name ON public.task_clients
  FOR EACH ROW EXECUTE FUNCTION public.task_clients_rename();

-- RLS : toute l'équipe
ALTER TABLE public.task_statuses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_priorities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.task_clients ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "task_statuses: team" ON public.task_statuses;
CREATE POLICY "task_statuses: team" ON public.task_statuses FOR ALL TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "task_priorities: team" ON public.task_priorities;
CREATE POLICY "task_priorities: team" ON public.task_priorities FOR ALL TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "task_clients: team" ON public.task_clients;
CREATE POLICY "task_clients: team" ON public.task_clients FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.task_statuses, public.task_priorities, public.task_clients TO authenticated;

-- 'Terminé' ne peut pas être supprimé (il sert à masquer les tâches finies)
CREATE OR REPLACE FUNCTION public.task_statuses_keep_done()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.key = 'done' THEN RAISE EXCEPTION 'L''état Terminé ne peut pas être supprimé'; END IF;
  RETURN OLD;
END; $$;
DROP TRIGGER IF EXISTS task_statuses_keep_done_trg ON public.task_statuses;
CREATE TRIGGER task_statuses_keep_done_trg BEFORE DELETE ON public.task_statuses
  FOR EACH ROW EXECUTE FUNCTION public.task_statuses_keep_done();

-- Ordre manuel des lignes (glisser-déposer) ; initialisé selon l'ordre actuel
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS position double precision;
UPDATE public.tasks t SET position = r.n
  FROM (SELECT id, row_number() OVER (ORDER BY priority, due_date NULLS LAST, created_at DESC) AS n FROM public.tasks) r
 WHERE r.id = t.id AND t.position IS NULL;

-- Contrôle
SELECT (SELECT count(*) FROM public.task_statuses) AS etats,
       (SELECT count(*) FROM public.task_priorities) AS prios,
       (SELECT count(*) FROM public.task_clients) AS clients;
