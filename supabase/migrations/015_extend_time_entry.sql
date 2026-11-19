-- RPC permettant à un utilisateur d'ajuster l'heure de fin d'une de ses entrées.
-- Recalcule duration_seconds depuis started_at pour rester cohérent.
CREATE OR REPLACE FUNCTION public.extend_time_entry(
    entry_id  uuid,
    new_ended_at timestamptz
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    UPDATE public.time_entries
    SET
        ended_at         = new_ended_at,
        duration_seconds = GREATEST(1, EXTRACT(EPOCH FROM (new_ended_at - started_at))::integer)
    WHERE id = entry_id
      AND user_id = auth.uid()
      AND ended_at IS NOT NULL;      -- ne touche pas un timer actif

    IF NOT FOUND THEN
        RAISE EXCEPTION 'entry not found or not owned by current user';
    END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.extend_time_entry(uuid, timestamptz) TO authenticated;
