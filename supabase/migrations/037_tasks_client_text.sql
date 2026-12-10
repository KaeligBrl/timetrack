-- Les tâches ont leur propre colonne client (texte libre), sans lien avec les clients du timer.
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS client text;
UPDATE public.tasks t SET client = p.name FROM public.projects p WHERE p.id = t.client_id AND t.client IS NULL;
CREATE INDEX IF NOT EXISTS tasks_client_name_idx ON public.tasks (lower(client));

-- Supprime les clients créés uniquement pour les tâches (aucun membre, aucun projet timer)
ALTER TABLE public.tasks DROP COLUMN IF EXISTS client_id;
DELETE FROM public.projects p
 WHERE p.in_tasks
   AND NOT EXISTS (SELECT 1 FROM public.project_members m WHERE m.project_id = p.id)
   AND NOT EXISTS (SELECT 1 FROM public.branches b WHERE b.project_id = p.id);

ALTER TABLE public.projects DROP COLUMN IF EXISTS in_tasks;
DROP FUNCTION IF EXISTS public.list_task_clients();
DROP FUNCTION IF EXISTS public.list_all_clients();
DROP FUNCTION IF EXISTS public.create_client_for_tasks(text);

-- Contrôle
SELECT client, count(*) FROM public.tasks GROUP BY client ORDER BY client;
