-- Corrige « duplicate key projects_slug_key » : la recherche d'un slug libre
-- ne voyait que les projets visibles par l'utilisateur (RLS). En SECURITY DEFINER,
-- elle voit tous les projets et ajoute -2, -3… si le nom existe déjà ailleurs.
CREATE OR REPLACE FUNCTION public.set_project_slug()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  base_slug TEXT;
  candidate TEXT;
  suffix INTEGER := 2;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.name IS NOT DISTINCT FROM OLD.name
     AND NEW.slug IS NOT NULL THEN
    RETURN NEW;
  END IF;

  base_slug := public.project_slug_base(NEW.name);
  candidate := base_slug;

  WHILE EXISTS (
    SELECT 1 FROM public.projects
    WHERE slug = candidate AND id IS DISTINCT FROM NEW.id
  ) LOOP
    candidate := base_slug || '-' || suffix;
    suffix := suffix + 1;
  END LOOP;

  NEW.slug := candidate;
  RETURN NEW;
END;
$$;
