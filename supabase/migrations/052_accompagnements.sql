-- Accompagnements au mois, au trimestre, au semestre ou à l'année (NULL : projet ponctuel).
-- La date de fin est l'échéance du projet (branches.due_date).
ALTER TABLE public.branches ADD COLUMN IF NOT EXISTS renewal_months int CHECK (renewal_months IN (1, 3, 6, 12));

CREATE OR REPLACE FUNCTION public.set_branch_renewal(p_branch_id uuid, p_months int, p_due_date date)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF public.is_project_member((SELECT project_id FROM public.branches WHERE id = p_branch_id)) IS NOT TRUE THEN
    RAISE EXCEPTION 'Réservé aux membres du projet.';
  END IF;
  UPDATE public.branches SET renewal_months = p_months, due_date = p_due_date WHERE id = p_branch_id;
END $$;
REVOKE ALL ON FUNCTION public.set_branch_renewal(uuid, int, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_branch_renewal(uuid, int, date) TO authenticated;

-- Rendez-vous de bilan, relié à l'accompagnement, avec toutes les personnes assignées
ALTER TABLE public.appointments ADD COLUMN IF NOT EXISTS branch_id uuid REFERENCES public.branches(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS appointments_branch_idx ON public.appointments (branch_id) WHERE branch_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.schedule_branch_review(p_branch_id uuid, p_date date)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  b record;
  v_id uuid;
BEGIN
  SELECT x.name, x.project_id, x.due_date, p.name AS client INTO b
    FROM public.branches x JOIN public.projects p ON p.id = x.project_id WHERE x.id = p_branch_id;
  IF public.is_project_member(b.project_id) IS NOT TRUE THEN RAISE EXCEPTION 'Réservé aux membres du projet.'; END IF;
  INSERT INTO public.appointments (date, client, subject, notes, created_by, branch_id)
    VALUES (p_date, b.client, 'Bilan d’accompagnement : ' || b.name,
            'Prendre la température et voir si on renouvelle.' || COALESCE(' Fin prévue le ' || to_char(b.due_date, 'DD/MM/YYYY') || '.', ''),
            auth.uid(), p_branch_id)
    RETURNING id INTO v_id;
  INSERT INTO public.appointment_members (appointment_id, user_id)
    SELECT v_id, user_id FROM public.branch_assignments WHERE branch_id = p_branch_id;
  RETURN v_id;
END $$;
REVOKE ALL ON FUNCTION public.schedule_branch_review(uuid, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.schedule_branch_review(uuid, date) TO authenticated;

-- Rappels : 30 jours avant la fin, 7 jours avant, puis le jour même (pas celui de 30 jours pour un accompagnement au mois).
-- Un seul rappel visible par projet, le dernier atteint. L'identifiant dépend de la date : prolonger efface le rappel.
CREATE OR REPLACE FUNCTION public.get_renewal_alerts()
RETURNS TABLE (id uuid, created_at timestamptz, due_date date,
               branch_id uuid, branch_name text, project_id uuid, project_slug text, project_name text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Non connecté' USING ERRCODE = '42501'; END IF;
  RETURN QUERY
    SELECT DISTINCT ON (b.id)
           md5(b.id::text || b.due_date::text || d.days::text)::uuid, r.remind_at, b.due_date,
           b.id, b.name::text, p.id, p.slug::text, p.name::text
    FROM branches b
    JOIN projects p ON p.id = b.project_id AND p.status = 'active'
    JOIN branch_assignments a ON a.branch_id = b.id AND a.user_id = auth.uid()
    CROSS JOIN (VALUES (30), (7), (0)) d(days)
    CROSS JOIN LATERAL (SELECT (b.due_date - d.days + time '09:00') AT TIME ZONE 'Europe/Paris' AS remind_at) r
    WHERE b.renewal_months IS NOT NULL AND (d.days < 30 OR b.renewal_months > 1) AND b.status = 'active'
      AND r.remind_at <= now() AND b.due_date > current_date - 60
    ORDER BY b.id, d.days;
END $$;
REVOKE ALL ON FUNCTION public.get_renewal_alerts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_renewal_alerts() TO authenticated;

NOTIFY pgrst, 'reload schema';
