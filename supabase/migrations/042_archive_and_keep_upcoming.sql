-- Tâches archivées (les terminées restent visibles tant qu'on ne les archive pas)
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS archived_at timestamptz;

-- Rendez-vous gardé dans « À venir » même si sa date est passée
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS keep_upcoming boolean NOT NULL DEFAULT false;

-- Équipe d'un rendez-vous remplacée en une seule fois (évite qu'un rafraîchissement en direct
-- tombe entre la suppression et l'ajout et fasse perdre des personnes)
CREATE OR REPLACE FUNCTION public.set_appointment_members(p_appointment uuid, p_users uuid[])
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  DELETE FROM public.appointment_members
   WHERE appointment_id = p_appointment AND NOT (user_id = ANY (coalesce(p_users, '{}')));
  INSERT INTO public.appointment_members (appointment_id, user_id)
  SELECT p_appointment, u FROM unnest(coalesce(p_users, '{}')) AS u
  ON CONFLICT DO NOTHING;
END $$;
GRANT EXECUTE ON FUNCTION public.set_appointment_members(uuid, uuid[]) TO authenticated;
