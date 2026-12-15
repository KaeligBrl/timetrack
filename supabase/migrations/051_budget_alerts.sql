-- Alertes de temps alloué : 80 % puis 100 %, pour les personnes assignées au projet.
-- Calculées à la lecture (donc timers en cours compris), une seule fois par seuil et par période.
CREATE TABLE IF NOT EXISTS public.budget_alerts (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id         uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  threshold         int  NOT NULL CHECK (threshold IN (80, 100)),
  period            text NOT NULL, -- 'total' ou '2026-12' pour un temps mensuel
  logged_seconds    bigint NOT NULL,
  allocated_seconds bigint NOT NULL,
  silent            boolean NOT NULL DEFAULT false, -- seuil connu mais à ne pas signaler
  created_at        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (branch_id, threshold, period)
);
ALTER TABLE public.budget_alerts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.budget_alerts FROM PUBLIC, anon, authenticated; -- lecture par get_budget_alerts() seulement

-- Met à jour les alertes des projets actifs d'une personne (NULL : tous les projets)
CREATE OR REPLACE FUNCTION public.sync_budget_alerts(p_user uuid, p_silent boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_now   timestamp := now() AT TIME ZONE 'Europe/Paris';
  v_month timestamptz := date_trunc('month', v_now) AT TIME ZONE 'Europe/Paris';
  r record;
BEGIN
  FOR r IN
    SELECT b.id,
           CASE WHEN b.allocation_period = 'monthly' THEN to_char(v_now, 'YYYY-MM') ELSE 'total' END AS period,
           round(b.allocated_hours * 3600)::bigint AS allocated,
           COALESCE((
             SELECT sum(COALESCE(CASE WHEN t.ended_at IS NOT NULL THEN t.duration_seconds END,
                                 EXTRACT(epoch FROM COALESCE(t.ended_at, now()) - t.started_at)))
             FROM time_entries t
             WHERE t.branch_id = b.id AND (b.allocation_period <> 'monthly' OR t.started_at >= v_month)
           ), 0)::bigint AS logged
    FROM branches b
    WHERE b.status = 'active'
      AND (p_user IS NULL OR EXISTS (SELECT 1 FROM branch_assignments a WHERE a.branch_id = b.id AND a.user_id = p_user))
  LOOP
    -- Temps alloué augmenté ou temps corrigé : l'alerte n'est plus vraie, elle pourra se redéclencher
    DELETE FROM budget_alerts
      WHERE branch_id = r.id AND period = r.period AND (r.allocated <= 0 OR r.logged * 100 < r.allocated * threshold);
    IF r.allocated > 0 AND r.logged * 100 >= r.allocated * 80 THEN
      INSERT INTO budget_alerts (branch_id, threshold, period, logged_seconds, allocated_seconds, silent)
      SELECT r.id, s, r.period, r.logged, r.allocated, p_silent OR (s = 80 AND r.logged >= r.allocated)
      FROM unnest(ARRAY[80, 100]) s WHERE r.logged * 100 >= r.allocated * s
      ON CONFLICT (branch_id, threshold, period) DO NOTHING;
    END IF;
  END LOOP;
END $$;
REVOKE ALL ON FUNCTION public.sync_budget_alerts(uuid, boolean) FROM PUBLIC, anon, authenticated;

-- Mes alertes, les plus récentes d'abord
CREATE OR REPLACE FUNCTION public.get_budget_alerts()
RETURNS TABLE (id uuid, created_at timestamptz, threshold int, logged_seconds bigint, allocated_seconds bigint, monthly boolean,
               branch_id uuid, branch_name text, project_id uuid, project_slug text, project_name text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
#variable_conflict use_column
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Non connecté' USING ERRCODE = '42501'; END IF;
  PERFORM public.sync_budget_alerts(auth.uid(), false);
  RETURN QUERY
    SELECT x.id, x.created_at, x.threshold, x.logged_seconds, x.allocated_seconds, x.period <> 'total',
           b.id, b.name::text, p.id, p.slug::text, p.name::text
    FROM budget_alerts x
    JOIN branches b ON b.id = x.branch_id
    JOIN projects p ON p.id = b.project_id
    JOIN branch_assignments a ON a.branch_id = b.id AND a.user_id = auth.uid()
    WHERE NOT x.silent
    ORDER BY x.created_at DESC LIMIT 40;
END $$;
REVOKE ALL ON FUNCTION public.get_budget_alerts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_budget_alerts() TO authenticated;

-- « Lu » et « supprimé » valent aussi pour ces alertes, qui ne sont pas des commentaires
ALTER TABLE public.notification_states DROP CONSTRAINT IF EXISTS notification_states_comment_id_fkey;

-- Les projets déjà au-delà d'un seuil aujourd'hui ne déclenchent rien
SELECT public.sync_budget_alerts(NULL, true);

NOTIFY pgrst, 'reload schema';
