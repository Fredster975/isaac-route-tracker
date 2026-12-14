create table public.sends (
  id uuid primary key,
  session_id uuid,
  climbed_at timestamptz not null,
  level text not null check (level in ('pink','green','yellow','red','blue','white','lightblue','orange','brown','lime','black')),
  sector text check (sector in ('shapirit','mirror','shiitake','swiss','training')),
  result text not null check (result in ('flash','send','project')),
  attempts int check (attempts between 1 and 200),
  notes text check (char_length(notes) <= 500),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index sends_climbed_at on public.sends (climbed_at);
create index sends_session on public.sends (session_id);
alter table public.sends enable row level security;
revoke all on public.sends from anon, authenticated;
grant select, insert, update on public.sends to walltime_api;
create policy walltime_api_all on public.sends for all to walltime_api using (true) with check (true);
