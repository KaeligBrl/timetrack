-- Coffre : deux identifiants par site, client et admin. Les identifiants déjà saisis deviennent « client ».
ALTER TABLE public.client_credentials
  ADD COLUMN IF NOT EXISTS admin_username_enc text,
  ADD COLUMN IF NOT EXISTS admin_password_enc text,
  ALTER COLUMN username_enc DROP NOT NULL,
  ALTER COLUMN password_enc DROP NOT NULL;
ALTER TABLE public.vault_challenges ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'client' CHECK (kind IN ('client', 'admin'));
