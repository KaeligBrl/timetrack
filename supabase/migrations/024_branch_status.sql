alter table branches
  add column if not exists status text not null default 'active'
    check (status in ('active', 'completed')),
  add column if not exists completed_at timestamptz;
