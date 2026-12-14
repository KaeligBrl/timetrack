-- 1) Notifications instantanées : diffuse les nouveaux commentaires (Realtime respecte la RLS)
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'branch_comments') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.branch_comments;
  END IF;
END $$;

-- 2) Centre de notifications : date de dernière lecture, par personne (synchronisée web + app)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS notifications_read_at timestamptz NOT NULL DEFAULT now();

-- 3) Fichiers des projets (bucket privé « project-files », dossier = id du projet)
CREATE TABLE IF NOT EXISTS public.branch_files (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id   uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  name        text NOT NULL,
  path        text NOT NULL UNIQUE,
  size        bigint NOT NULL DEFAULT 0,
  mime        text,
  uploaded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL DEFAULT auth.uid(),
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS branch_files_branch_idx ON public.branch_files (branch_id, created_at DESC);
ALTER TABLE public.branch_files ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "branch_files: members" ON public.branch_files;
CREATE POLICY "branch_files: members" ON public.branch_files FOR ALL TO authenticated
  USING (public.is_project_member((SELECT project_id FROM public.branches b WHERE b.id = branch_id)))
  WITH CHECK (public.is_project_member((SELECT project_id FROM public.branches b WHERE b.id = branch_id)));
GRANT SELECT, INSERT, UPDATE, DELETE ON public.branch_files TO authenticated;

INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('project-files', 'project-files', false, 52428800)
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 52428800;

DROP POLICY IF EXISTS "project_files_members" ON storage.objects;
CREATE POLICY "project_files_members" ON storage.objects FOR ALL TO authenticated
  USING (bucket_id = 'project-files' AND public.is_project_member((SELECT project_id FROM public.branches b WHERE b.id::text = (storage.foldername(name))[1])))
  WITH CHECK (bucket_id = 'project-files' AND public.is_project_member((SELECT project_id FROM public.branches b WHERE b.id::text = (storage.foldername(name))[1])));
