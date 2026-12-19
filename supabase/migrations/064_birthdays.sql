-- Anniversaires : jour et mois seulement (pas l'année), au format MM-JJ.
-- Visible par l'équipe (les profils sont déjà lisibles par les membres connectés).
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS birthday text;
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_birthday_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_birthday_check
  CHECK (birthday IS NULL OR birthday ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$');

-- Doit afficher : anniversaires_prets = true
SELECT EXISTS (
  SELECT 1 FROM information_schema.columns
  WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'birthday'
) AS anniversaires_prets;
