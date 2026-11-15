-- Store first and last names separately on each profile.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS first_name TEXT,
  ADD COLUMN IF NOT EXISTS last_name TEXT;

-- Best-effort migration for existing users whose profile only has full_name.
UPDATE public.profiles
SET
  first_name = COALESCE(first_name, NULLIF(split_part(trim(full_name), ' ', 1), '')),
  last_name = COALESCE(
    last_name,
    NULLIF(trim(regexp_replace(trim(full_name), '^[^[:space:]]+[[:space:]]*', '')), '')
  )
WHERE full_name IS NOT NULL;

-- Keep profile fields synchronized whenever a user updates their Auth metadata.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_first_name TEXT;
  v_last_name TEXT;
  v_full_name TEXT;
BEGIN
  v_first_name := NULLIF(trim(NEW.raw_user_meta_data ->> 'first_name'), '');
  v_last_name := NULLIF(trim(NEW.raw_user_meta_data ->> 'last_name'), '');

  IF v_first_name IS NULL AND v_last_name IS NULL THEN
    v_full_name := NULLIF(trim(NEW.raw_user_meta_data ->> 'full_name'), '');
    IF v_full_name IS NOT NULL THEN
      v_first_name := split_part(v_full_name, ' ', 1);
      v_last_name := NULLIF(trim(regexp_replace(v_full_name, '^[^[:space:]]+[[:space:]]*', '')), '');
    END IF;
  END IF;

  v_full_name := NULLIF(trim(concat_ws(' ', v_first_name, v_last_name)), '');

  INSERT INTO public.profiles (id, first_name, last_name, full_name, avatar_url, email)
  VALUES (
    NEW.id,
    v_first_name,
    v_last_name,
    v_full_name,
    NEW.raw_user_meta_data ->> 'avatar_url',
    NEW.email
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    first_name = COALESCE(EXCLUDED.first_name, public.profiles.first_name),
    last_name = COALESCE(EXCLUDED.last_name, public.profiles.last_name),
    full_name = COALESCE(EXCLUDED.full_name, public.profiles.full_name),
    avatar_url = COALESCE(EXCLUDED.avatar_url, public.profiles.avatar_url);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT OR UPDATE OF email, raw_user_meta_data ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
