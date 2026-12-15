-- To Do : onglet Accompagnements (au mois, au trimestre, au semestre, à l'année).
-- Remplace la ligne « Accompagnement » des projets (052) ; ce qui y a déjà été saisi est repris ici.
CREATE TABLE IF NOT EXISTS public.accompaniments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client     text,
  subject    text NOT NULL DEFAULT 'Accompagnement' CHECK (length(trim(subject)) > 0),
  months     int  NOT NULL DEFAULT 3 CHECK (months IN (1, 3, 6, 12)),
  end_date   date,
  notes      text,
  ended      boolean NOT NULL DEFAULT false,
  created_by uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.accompaniment_members (
  accompaniment_id uuid NOT NULL REFERENCES public.accompaniments(id) ON DELETE CASCADE,
  user_id          uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  PRIMARY KEY (accompaniment_id, user_id)
);
-- Rendez-vous de bilan reliés
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS accompaniment_id uuid REFERENCES public.accompaniments(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS appointments_accompaniment_idx ON public.appointments (accompaniment_id) WHERE accompaniment_id IS NOT NULL;

-- Même liste de clients que le reste du To Do
DROP TRIGGER IF EXISTS accompaniments_client_to_list_trg ON public.accompaniments;
CREATE TRIGGER accompaniments_client_to_list_trg BEFORE INSERT OR UPDATE OF client ON public.accompaniments
  FOR EACH ROW EXECUTE FUNCTION public.tasks_client_to_list();
CREATE OR REPLACE FUNCTION public.task_clients_rename()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.name IS DISTINCT FROM OLD.name THEN
    UPDATE public.tasks          SET client = trim(NEW.name) WHERE lower(trim(client)) = lower(trim(OLD.name));
    UPDATE public.appointments   SET client = trim(NEW.name) WHERE lower(trim(client)) = lower(trim(OLD.name));
    UPDATE public.quotes         SET client = trim(NEW.name) WHERE lower(trim(client)) = lower(trim(OLD.name));
    UPDATE public.accompaniments SET client = trim(NEW.name) WHERE lower(trim(client)) = lower(trim(OLD.name));
  END IF;
  RETURN NEW;
END; $$;

-- Toute l'équipe, avec le code de double authentification s'il est activé, et mises à jour en direct
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['accompaniments', 'accompaniment_members'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC, anon', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON public.%I TO authenticated', t);
    EXECUTE format('DROP POLICY IF EXISTS team ON public.%I', t);
    EXECUTE format('CREATE POLICY team ON public.%I FOR ALL TO authenticated USING (true) WITH CHECK (true)', t);
    EXECUTE format('DROP POLICY IF EXISTS mfa_required ON public.%I', t);
    EXECUTE format('CREATE POLICY mfa_required ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.mfa_ok())) WITH CHECK ((SELECT public.mfa_ok()))', t);
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

-- Équipe remplacée en une seule fois
CREATE OR REPLACE FUNCTION public.set_accompaniment_members(p_accompaniment uuid, p_users uuid[])
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  DELETE FROM public.accompaniment_members
   WHERE accompaniment_id = p_accompaniment AND NOT (user_id = ANY (coalesce(p_users, '{}')));
  INSERT INTO public.accompaniment_members (accompaniment_id, user_id)
  SELECT p_accompaniment, u FROM unnest(coalesce(p_users, '{}')) AS u
  ON CONFLICT DO NOTHING;
END $$;
REVOKE ALL ON FUNCTION public.set_accompaniment_members(uuid, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_accompaniment_members(uuid, uuid[]) TO authenticated;

-- Rendez-vous de bilan, avec la même équipe
CREATE OR REPLACE FUNCTION public.schedule_accompaniment_review(p_accompaniment uuid, p_date date)
RETURNS uuid LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  a public.accompaniments;
  v_id uuid;
BEGIN
  SELECT * INTO a FROM public.accompaniments WHERE id = p_accompaniment;
  IF a.id IS NULL THEN RAISE EXCEPTION 'Accompagnement introuvable.'; END IF;
  INSERT INTO public.appointments (date, client, subject, notes, accompaniment_id)
    VALUES (p_date, a.client, 'Bilan : ' || a.subject,
            'Prendre la température et voir si on renouvelle.' || COALESCE(' Fin prévue le ' || to_char(a.end_date, 'DD/MM/YYYY') || '.', ''), a.id)
    RETURNING id INTO v_id;
  INSERT INTO public.appointment_members (appointment_id, user_id)
    SELECT v_id, user_id FROM public.accompaniment_members WHERE accompaniment_id = a.id;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.schedule_accompaniment_review(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.schedule_accompaniment_review(uuid, date) TO authenticated;

-- Reprise de ce qui a été saisi sur les projets (une seule fois : la période est ensuite vidée)
DO $$
DECLARE r record; v_id uuid;
BEGIN
  FOR r IN SELECT b.id, b.name, b.renewal_months, b.due_date, b.status = 'completed' AS done, p.name AS client
           FROM public.branches b JOIN public.projects p ON p.id = b.project_id WHERE b.renewal_months IS NOT NULL LOOP
    INSERT INTO public.accompaniments (client, subject, months, end_date, ended)
      VALUES (r.client, r.name, r.renewal_months, r.due_date, r.done) RETURNING id INTO v_id;
    INSERT INTO public.accompaniment_members SELECT v_id, user_id FROM public.branch_assignments WHERE branch_id = r.id;
    UPDATE public.appointments SET accompaniment_id = v_id WHERE branch_id = r.id;
    UPDATE public.branches SET renewal_months = NULL WHERE id = r.id;
  END LOOP;
END $$;

-- Rappels : 30 jours avant la fin, 7 jours avant, puis le jour même (pas celui de 30 jours au mois).
-- Mêmes colonnes qu'avant, pour les apps pas encore à jour.
CREATE OR REPLACE FUNCTION public.get_renewal_alerts()
RETURNS TABLE (id uuid, created_at timestamptz, due_date date,
               branch_id uuid, branch_name text, project_id uuid, project_slug text, project_name text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Non connecté' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
    SELECT DISTINCT ON (a.id)
           md5(a.id::text || a.end_date::text || d.days::text)::uuid, r.remind_at, a.end_date,
           NULL::uuid, a.subject, NULL::uuid, NULL::text, a.client
    FROM accompaniments a
    JOIN accompaniment_members m ON m.accompaniment_id = a.id AND m.user_id = auth.uid()
    CROSS JOIN (VALUES (30), (7), (0)) d(days)
    CROSS JOIN LATERAL (SELECT (a.end_date - d.days + time '09:00') AT TIME ZONE 'Europe/Paris' AS remind_at) r
    WHERE NOT a.ended AND (d.days < 30 OR a.months > 1)
      AND r.remind_at <= now() AND a.end_date > current_date - 60
    ORDER BY a.id, d.days;
END $$;

NOTIFY pgrst, 'reload schema';

-- Accompagnements repris depuis les projets (vide si rien n'avait été saisi)
SELECT client, subject, months, end_date FROM public.accompaniments ORDER BY end_date;
