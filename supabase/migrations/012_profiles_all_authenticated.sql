-- Allow any authenticated user to read all profiles (needed for the team settings page)
CREATE POLICY "authenticated users can read all profiles"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (true);
