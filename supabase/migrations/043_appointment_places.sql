-- Lieux des rendez-vous configurables (emoji + nom), gérés dans Réglages To Do.
-- appointments.place reste un texte « emoji nom » ; renommer un lieu met à jour ses rendez-vous.

CREATE TABLE IF NOT EXISTS public.appointment_places (
  id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  emoji    text NOT NULL DEFAULT '📍',
  label    text NOT NULL CHECK (length(trim(label)) > 0),
  position int  NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX IF NOT EXISTS appointment_places_label_uq ON public.appointment_places (lower(trim(label)));

INSERT INTO public.appointment_places (emoji, label, position) VALUES
  ('☎️', 'Visio / téléphone', 1), ('🅷', 'Chez nous', 2), ('🅰', 'Chez le client', 3)
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION public.appointment_places_rename()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE old_t text := trim(coalesce(OLD.emoji, '') || ' ' || OLD.label);
        new_t text := trim(coalesce(NEW.emoji, '') || ' ' || NEW.label);
BEGIN
  IF old_t <> new_t THEN
    UPDATE public.appointments SET place = new_t WHERE place = old_t;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS appointment_places_rename_trg ON public.appointment_places;
CREATE TRIGGER appointment_places_rename_trg AFTER UPDATE OF emoji, label ON public.appointment_places
  FOR EACH ROW EXECUTE FUNCTION public.appointment_places_rename();

ALTER TABLE public.appointment_places ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "appointment_places: team" ON public.appointment_places;
CREATE POLICY "appointment_places: team" ON public.appointment_places FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.appointment_places TO authenticated;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'appointment_places') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.appointment_places;
  END IF;
END $$;
