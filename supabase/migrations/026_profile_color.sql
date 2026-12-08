-- Couleur personnelle de chaque membre (choisie librement dans « Mon profil »).
-- Format #RRGGBB ; NULL = couleur automatique.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS color text
  CHECK (color IS NULL OR color ~ '^#[0-9A-Fa-f]{6}$');
