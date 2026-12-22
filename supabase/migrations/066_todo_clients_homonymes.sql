-- To Do (tâches, rendez-vous, devis, accompagnements) : même règle que les clients du timer (065).
-- Saisir « c.r.t » sur une tâche quand « CRT » existe → la tâche prend « CRT » (pas de doublon).
-- Créer ou renommer un client de la liste en un nom déjà pris → refusé.

CREATE OR REPLACE FUNCTION public.tasks_client_to_list()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE same text;
BEGIN
  IF NEW.client IS NOT NULL AND length(trim(NEW.client)) > 0 THEN
    NEW.client := trim(NEW.client);
    SELECT name INTO same FROM public.task_clients
     WHERE public.client_key(name) = public.client_key(NEW.client) AND public.client_key(name) <> '' LIMIT 1;
    IF same IS NOT NULL THEN
      NEW.client := same;
    ELSE
      INSERT INTO public.task_clients (name) VALUES (NEW.client) ON CONFLICT DO NOTHING;
    END IF;
  ELSE
    NEW.client := NULL;
  END IF;
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION public.task_clients_no_homonym()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE other text; k text := public.client_key(NEW.name);
BEGIN
  IF k = '' THEN RETURN NEW; END IF;
  SELECT name INTO other FROM public.task_clients
   WHERE id IS DISTINCT FROM NEW.id AND public.client_key(name) = k LIMIT 1;
  IF other IS NOT NULL THEN
    RAISE EXCEPTION 'Le client « % » existe déjà (même nom à la ponctuation près).', other USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS task_clients_no_homonym ON public.task_clients;
CREATE TRIGGER task_clients_no_homonym BEFORE INSERT OR UPDATE OF name ON public.task_clients
  FOR EACH ROW EXECUTE FUNCTION public.task_clients_no_homonym();

-- Doublons déjà présents dans la To Do : à renommer ou supprimer à la main si la colonne n'est pas vide.
SELECT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'task_clients_no_homonym') AS todo_homonymes_bloques,
  (SELECT string_agg(l, ' | ') FROM (
     SELECT string_agg(name, ' = ' ORDER BY name) AS l FROM public.task_clients
      GROUP BY public.client_key(name) HAVING count(*) > 1) d) AS doublons_todo;
