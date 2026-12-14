alter table public.sessions add column owner text not null default 'riley' check (owner in ('riley','freddy'));
alter table public.sends add column owner text not null default 'riley' check (owner in ('riley','freddy'));
create index sessions_owner_started on public.sessions (owner, started_at);
create index sends_owner_climbed on public.sends (owner, climbed_at);
