-- Refuse un client dont le nom est le même qu'un autre une fois simplifié :
-- « CRT », « c.r.t », « C R T » ou « Crt » sont le même client (accents, casse, espaces et ponctuation ignorés).

CREATE OR REPLACE FUNCTION public.client_key(p_name text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT regexp_replace(
    translate(lower(coalesce(p_name, '')),
      'àáâãäåāçćčèéêëēęìíîïīñńòóôõöøōœùúûüūýÿž',
      'aaaaaaacccceeeeeeiiiiinnooooooooeuuuuuyyz'),
    '[^a-z0-9]', '', 'g')
$$;

CREATE OR REPLACE FUNCTION public.projects_no_homonym()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  k text := public.client_key(NEW.name);
  other text;
BEGIN
  IF k = '' THEN RETURN NEW; END IF;
  SELECT p.name INTO other FROM public.projects p
   WHERE p.id IS DISTINCT FROM NEW.id AND public.client_key(p.name) = k
   LIMIT 1;
  IF other IS NOT NULL THEN
    RAISE EXCEPTION 'Le client « % » existe déjà (même nom à la ponctuation près).', other
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS projects_no_homonym ON public.projects;
CREATE TRIGGER projects_no_homonym
  BEFORE INSERT OR UPDATE OF name ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.projects_no_homonym();

-- Doublons déjà présents : à fusionner à la main si la colonne n'est pas vide.
SELECT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'projects_no_homonym') AS homonymes_bloques,
  (SELECT string_agg(l, ' | ') FROM (
     SELECT string_agg(name, ' = ' ORDER BY created_at) AS l FROM public.projects
      GROUP BY public.client_key(name) HAVING count(*) > 1) d) AS doublons_existants;
