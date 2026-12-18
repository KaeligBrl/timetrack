-- Coffre : en plus des sites, des identifiants de plateformes (Instagram, Facebook, Google…) avec leur nom.
ALTER TABLE public.client_credentials ADD COLUMN IF NOT EXISTS platform text NOT NULL DEFAULT '' CHECK (length(platform) <= 80);
ALTER TABLE public.client_credentials DROP CONSTRAINT IF EXISTS client_credentials_site_type_check;
ALTER TABLE public.client_credentials ADD CONSTRAINT client_credentials_site_type_check CHECK (site_type IN ('', 'vitrine', 'ecommerce', 'plateforme'));

-- Doit afficher : plateformes_pretes = true
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'client_credentials' AND column_name = 'platform') AS plateformes_pretes;
