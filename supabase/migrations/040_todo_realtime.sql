-- To Do en direct : diffuse les changements des tables To Do (Supabase Realtime).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['tasks','task_members','appointments','appointment_members','quotes','task_statuses','task_priorities','task_clients'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = t) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
    END IF;
  END LOOP;
END $$;

-- Contrôle : doit lister les 8 tables
SELECT tablename FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename IN
  ('tasks','task_members','appointments','appointment_members','quotes','task_statuses','task_priorities','task_clients');
