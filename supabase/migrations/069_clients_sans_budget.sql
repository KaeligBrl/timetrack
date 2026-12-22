-- Clients sans budget (bénévolat, associations, nous-mêmes) : pas de budget devis, de temps alloué ni de budget HT.
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS no_budget boolean NOT NULL DEFAULT false;

-- Réglé depuis Paramètres › Clients, par tout membre du client.
CREATE OR REPLACE FUNCTION public.set_client_no_budget(p_project_id uuid, p_value boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.project_members WHERE project_id = p_project_id AND user_id = auth.uid()) THEN
    RAISE EXCEPTION 'Vous n''êtes pas membre de ce client.';
  END IF;
  UPDATE public.projects SET no_budget = coalesce(p_value, false) WHERE id = p_project_id;
  RETURN FOUND;
END $$;

REVOKE ALL ON FUNCTION public.set_client_no_budget(uuid, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_client_no_budget(uuid, boolean) TO authenticated;

SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'projects' AND column_name = 'no_budget')
   AND EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'set_client_no_budget') AS clients_sans_budget;
