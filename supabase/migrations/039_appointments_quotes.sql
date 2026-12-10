-- To Do : rendez-vous et devis (même équipe, même liste de clients que les tâches)

-- ── Rendez-vous ─────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.appointments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  date       date NOT NULL DEFAULT current_date,
  time       time,
  client     text,
  place      text,
  subject    text NOT NULL DEFAULT 'Rendez-vous' CHECK (length(trim(subject)) > 0),
  notes      text,
  created_by uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS appointments_date_idx ON public.appointments (date, time);
CREATE TABLE IF NOT EXISTS public.appointment_members (
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  user_id        uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  PRIMARY KEY (appointment_id, user_id)
);

-- ── Devis (suivi uniquement : accepté / refusé) ─────────────────────────────
CREATE TABLE IF NOT EXISTS public.quotes (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL DEFAULT 'Nouveau devis' CHECK (length(trim(name)) > 0),
  client     text,
  status     text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','accepted','refused')),
  sent_on    date,
  decided_on date,
  notes      text,
  created_by uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Date de décision remplie / vidée automatiquement selon le statut
CREATE OR REPLACE FUNCTION public.quotes_touch()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status = 'pending' THEN NEW.decided_on := NULL;
  ELSIF TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status THEN NEW.decided_on := coalesce(NEW.decided_on, current_date);
  END IF;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS quotes_touch_trg ON public.quotes;
CREATE TRIGGER quotes_touch_trg BEFORE INSERT OR UPDATE ON public.quotes FOR EACH ROW EXECUTE FUNCTION public.quotes_touch();

-- Clients saisis → ajoutés à la liste commune des clients To Do
DROP TRIGGER IF EXISTS appointments_client_to_list_trg ON public.appointments;
CREATE TRIGGER appointments_client_to_list_trg BEFORE INSERT OR UPDATE OF client ON public.appointments
  FOR EACH ROW EXECUTE FUNCTION public.tasks_client_to_list();
DROP TRIGGER IF EXISTS quotes_client_to_list_trg ON public.quotes;
CREATE TRIGGER quotes_client_to_list_trg BEFORE INSERT OR UPDATE OF client ON public.quotes
  FOR EACH ROW EXECUTE FUNCTION public.tasks_client_to_list();

-- Renommer un client renomme aussi ses rendez-vous et devis
CREATE OR REPLACE FUNCTION public.task_clients_rename()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.name IS DISTINCT FROM OLD.name THEN
    UPDATE public.tasks        SET client = trim(NEW.name) WHERE lower(trim(client)) = lower(trim(OLD.name));
    UPDATE public.appointments SET client = trim(NEW.name) WHERE lower(trim(client)) = lower(trim(OLD.name));
    UPDATE public.quotes       SET client = trim(NEW.name) WHERE lower(trim(client)) = lower(trim(OLD.name));
  END IF;
  RETURN NEW;
END; $$;

-- RLS : toute l'équipe
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointment_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quotes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "appointments: team" ON public.appointments;
CREATE POLICY "appointments: team" ON public.appointments FOR ALL TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "appointment_members: team" ON public.appointment_members;
CREATE POLICY "appointment_members: team" ON public.appointment_members FOR ALL TO authenticated USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS "quotes: team" ON public.quotes;
CREATE POLICY "quotes: team" ON public.quotes FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.appointments, public.appointment_members, public.quotes TO authenticated;

-- ── Import de l'onglet RDV du Sheet (une seule fois : seulement si la table est vide) ──
INSERT INTO public.appointments (date, time, client, place, subject, notes, created_by)
SELECT s.d, s.h, s.client, s.place, s.subject,
       NULLIF((SELECT 'Équipe Sheet : ' || string_agg(n, ', ') FROM unnest(s.team) n
                WHERE NOT EXISTS (SELECT 1 FROM public.profiles pr WHERE public.project_slug_base(normalize(pr.first_name, NFC)) = public.project_slug_base(normalize(n, NFC)))), ''),
       NULL
  FROM (VALUES
  ('2026-12-07'::date, '11:00'::time, 'NEOIA', '☎️', 'Point visio intégration', ARRAY['Kaëlig', 'Mathilde']::text[]),
  ('2026-12-07'::date, '14:30'::time, 'Irripiscine', '🅷', 'Découverte des besoins', ARRAY['Enora', 'Mathilde']::text[]),
  ('2026-12-09'::date, '09:30'::time, 'Rochard & fils', '🅰', 'Découverte des besoins', ARRAY['Enora', 'Mathilde']::text[]),
  ('2026-12-09'::date, '14:30'::time, 'GBF by Aftral', '☎️', 'Point propal site web', ARRAY['Mathilde']::text[]),
  ('2026-12-10'::date, '07:00'::time, 'BNI', '🅰', 'Rdv hebdo', ARRAY['Enora', 'Mathilde', 'Emmy']::text[]),
  ('2026-12-11'::date, '07:00'::time, 'BNI', '🅰', 'Rdv hebdo', ARRAY['Olivier']::text[]),
  ('2026-12-11'::date, '14:00'::time, 'Les cordeliers', '🅷', 'Rendez-vous prof', ARRAY['Emmy', 'Enora']::text[])
  ) AS s(d, h, client, place, subject, team)
 WHERE NOT EXISTS (SELECT 1 FROM public.appointments);

INSERT INTO public.appointment_members (appointment_id, user_id)
SELECT DISTINCT a.id, pr.id
  FROM (VALUES
  ('2026-12-07'::date, '11:00'::time, 'NEOIA', '☎️', 'Point visio intégration', ARRAY['Kaëlig', 'Mathilde']::text[]),
  ('2026-12-07'::date, '14:30'::time, 'Irripiscine', '🅷', 'Découverte des besoins', ARRAY['Enora', 'Mathilde']::text[]),
  ('2026-12-09'::date, '09:30'::time, 'Rochard & fils', '🅰', 'Découverte des besoins', ARRAY['Enora', 'Mathilde']::text[]),
  ('2026-12-09'::date, '14:30'::time, 'GBF by Aftral', '☎️', 'Point propal site web', ARRAY['Mathilde']::text[]),
  ('2026-12-10'::date, '07:00'::time, 'BNI', '🅰', 'Rdv hebdo', ARRAY['Enora', 'Mathilde', 'Emmy']::text[]),
  ('2026-12-11'::date, '07:00'::time, 'BNI', '🅰', 'Rdv hebdo', ARRAY['Olivier']::text[]),
  ('2026-12-11'::date, '14:00'::time, 'Les cordeliers', '🅷', 'Rendez-vous prof', ARRAY['Emmy', 'Enora']::text[])
  ) AS s(d, h, client, place, subject, team)
  JOIN public.appointments a ON a.created_by IS NULL AND a.date = s.d AND a.time = s.h AND a.client = s.client
  CROSS JOIN LATERAL unnest(s.team) n
  JOIN public.profiles pr ON public.project_slug_base(normalize(pr.first_name, NFC)) = public.project_slug_base(normalize(n, NFC))
ON CONFLICT DO NOTHING;

-- Contrôle
SELECT (SELECT count(*) FROM public.appointments) AS rdv,
       (SELECT count(*) FROM public.appointment_members) AS rdv_personnes,
       (SELECT count(*) FROM public.quotes) AS devis;
