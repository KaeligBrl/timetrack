-- Coffre : type de site (vitrine ou e-commerce). Un client peut avoir les deux. Vide = pas encore précisé.
ALTER TABLE public.client_credentials
  ADD COLUMN IF NOT EXISTS site_type text NOT NULL DEFAULT '' CHECK (site_type IN ('', 'vitrine', 'ecommerce'));
NOTIFY pgrst, 'reload schema';
