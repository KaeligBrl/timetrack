-- Centre de notifications : lu / supprimé par notification, et « tout supprimer »
CREATE TABLE IF NOT EXISTS public.notification_states (
  user_id    uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE DEFAULT auth.uid(),
  comment_id uuid NOT NULL REFERENCES public.branch_comments(id) ON DELETE CASCADE,
  read       boolean NOT NULL DEFAULT false,
  dismissed  boolean NOT NULL DEFAULT false,
  PRIMARY KEY (user_id, comment_id)
);
ALTER TABLE public.notification_states ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "notification_states: own" ON public.notification_states;
CREATE POLICY "notification_states: own" ON public.notification_states FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_states TO authenticated;

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS notifications_cleared_at timestamptz;
