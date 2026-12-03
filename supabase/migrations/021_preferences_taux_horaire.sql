-- Ajoute le taux horaire dans les préférences utilisateur

ALTER TABLE public.user_preferences
  ADD COLUMN IF NOT EXISTS taux_horaire NUMERIC(10, 2) DEFAULT NULL;

-- DROP requis car le type de retour change (text -> jsonb)
DROP FUNCTION IF EXISTS public.get_preferences();
DROP FUNCTION IF EXISTS public.save_preferences(text,text,text,text,text,text);

-- Recrée get_preferences pour inclure taux_horaire
CREATE OR REPLACE FUNCTION public.get_preferences()
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT jsonb_build_object(
    'week_start',   COALESCE(p.week_start,   'monday'),
    'week_end',     COALESCE(p.week_end,     'friday'),
    'day_start',    COALESCE(p.day_start,    '08:30'),
    'day_end',      COALESCE(p.day_end,      '17:00'),
    'theme',        COALESCE(p.theme,        'system'),
    'date_format',  COALESCE(p.date_format,  'fr'),
    'taux_horaire', p.taux_horaire
  )
  FROM public.user_preferences p
  WHERE p.user_id = auth.uid()
  LIMIT 1;
$$;

-- Remplace save_preferences pour inclure p_taux_horaire
CREATE OR REPLACE FUNCTION public.save_preferences(
  p_theme       text DEFAULT NULL,
  p_date_format text DEFAULT NULL,
  p_week_start  text DEFAULT NULL,
  p_week_end    text DEFAULT NULL,
  p_day_start   text DEFAULT NULL,
  p_day_end     text DEFAULT NULL,
  p_taux_horaire numeric DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.user_preferences (
    user_id, week_start, week_end, day_start, day_end, theme, date_format, taux_horaire, updated_at
  ) VALUES (
    auth.uid(),
    COALESCE(p_week_start, 'monday'),
    COALESCE(p_week_end,   'friday'),
    COALESCE(p_day_start,  '08:30'),
    COALESCE(p_day_end,    '17:00'),
    COALESCE(p_theme,      'system'),
    COALESCE(p_date_format,'fr'),
    p_taux_horaire,
    now()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    week_start   = COALESCE(p_week_start,   user_preferences.week_start),
    week_end     = COALESCE(p_week_end,     user_preferences.week_end),
    day_start    = COALESCE(p_day_start,    user_preferences.day_start),
    day_end      = COALESCE(p_day_end,      user_preferences.day_end),
    theme        = COALESCE(p_theme,        user_preferences.theme),
    date_format  = COALESCE(p_date_format,  user_preferences.date_format),
    taux_horaire = p_taux_horaire,
    updated_at   = now();
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_preferences() TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_preferences(text,text,text,text,text,text,numeric) TO authenticated;
