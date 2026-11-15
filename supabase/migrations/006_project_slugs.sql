-- Add readable, unique slugs for project URLs while keeping UUIDs as primary keys.
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS slug TEXT;

CREATE OR REPLACE FUNCTION public.project_slug_base(input_name TEXT)
RETURNS TEXT
LANGUAGE SQL
IMMUTABLE
AS $$
  SELECT COALESCE(
    NULLIF(
      trim(BOTH '-' FROM regexp_replace(
        regexp_replace(
          translate(lower(trim(input_name)),
            'àáâäãåèéêëìíîïòóôöõùúûüýÿçñ',
            'aaaaaaeeeeiiiiooooouuuuyycn'
          ),
          '[^a-z0-9]+', '-', 'g'
        ),
        '-+', '-', 'g'
      )),
      ''
    ),
    'projet'
  );
$$;

DO $$
DECLARE
  project_row RECORD;
  base_slug TEXT;
  candidate TEXT;
  suffix INTEGER;
BEGIN
  FOR project_row IN
    SELECT id, name FROM public.projects ORDER BY created_at, id
  LOOP
    base_slug := public.project_slug_base(project_row.name);
    candidate := base_slug;
    suffix := 2;

    WHILE EXISTS (SELECT 1 FROM public.projects WHERE slug = candidate AND id <> project_row.id) LOOP
      candidate := base_slug || '-' || suffix;
      suffix := suffix + 1;
    END LOOP;

    UPDATE public.projects SET slug = candidate WHERE id = project_row.id;
  END LOOP;
END;
$$;

ALTER TABLE public.projects
  ALTER COLUMN slug SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS projects_slug_key
  ON public.projects (slug);

CREATE OR REPLACE FUNCTION public.set_project_slug()
RETURNS TRIGGER
LANGUAGE plpgsql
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

DROP TRIGGER IF EXISTS set_project_slug_trigger ON public.projects;
CREATE TRIGGER set_project_slug_trigger
  BEFORE INSERT OR UPDATE OF name ON public.projects
  FOR EACH ROW
  EXECUTE FUNCTION public.set_project_slug();
