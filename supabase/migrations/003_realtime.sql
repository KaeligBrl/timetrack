-- Migration 003: Enable Realtime for time_entries
-- Adds time_entries to the supabase_realtime publication so that
-- ActiveTimerBadge receives live postgres_changes events.

ALTER PUBLICATION supabase_realtime ADD TABLE public.time_entries;
