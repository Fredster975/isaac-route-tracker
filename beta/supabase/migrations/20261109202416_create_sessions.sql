create table public.sessions (
  id uuid primary key,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  minutes int not null check (minutes between 1 and 1440),
  source text not null check (source in ('timer', 'manual', 'claude')),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  synced_at timestamptz not null default now()
);
-- synced_at is set by the server on every write; clients pull rows changed since their last cursor.
create index sessions_synced_at on public.sessions (synced_at);
create index sessions_started_at on public.sessions (started_at) where deleted_at is null;
alter table public.sessions enable row level security;
-- No policies: only the service role (the Vercel server) can read or write.
revoke all on public.sessions from anon, authenticated;
