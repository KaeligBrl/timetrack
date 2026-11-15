create table if not exists public.user_preferences (
  user_id  uuid primary key references auth.users(id) on delete cascade,
  week_start  text not null default 'monday',
  week_end    text not null default 'friday',
  day_start   text not null default '08:30',
  day_end     text not null default '17:00',
  theme       text not null default 'system',
  date_format text not null default 'fr',
  updated_at  timestamptz not null default now()
);

alter table public.user_preferences enable row level security;

create policy "users can read own preferences"
  on public.user_preferences for select
  using (auth.uid() = user_id);

create policy "users can upsert own preferences"
  on public.user_preferences for insert
  with check (auth.uid() = user_id);

create policy "users can update own preferences"
  on public.user_preferences for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Droits d'accès pour les utilisateurs connectés
grant select, insert, update on public.user_preferences to authenticated;
