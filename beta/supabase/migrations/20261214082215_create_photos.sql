create table public.photos (
  send_id uuid primary key references public.sends(id) on delete cascade,
  owner text not null check (owner in ('riley','freddy')),
  mime text not null check (mime in ('image/jpeg','image/webp')),
  data bytea not null check (octet_length(data) <= 1500000),
  width int, height int,
  created_at timestamptz not null default now()
);
alter table public.photos enable row level security;
revoke all on public.photos from anon, authenticated;
grant select, insert, update, delete on public.photos to walltime_api;
create policy walltime_api_all on public.photos for all to walltime_api using (true) with check (true);
