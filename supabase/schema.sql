-- Isaac route tracker: Supabase setup
-- Run this once in your Supabase project (SQL Editor > New query > paste > Run).
-- Everyone who signs in shares one board: they can see and edit problems,
-- see everyone's logbooks, and change only their own logbook.

-- Climbers' display names
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '',
  updated_at timestamptz not null default now()
);

-- Problems on the wall (one row per problem; the problem's fields live in data)
create table if not exists public.routes (
  id text primary key,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users on delete set null default auth.uid()
);

-- Each climber's logbook: sends, projects, soft/hard votes and sessions
create table if not exists public.ticks (
  user_id uuid primary key references auth.users on delete cascade default auth.uid(),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;
alter table public.routes enable row level security;
alter table public.ticks enable row level security;

-- profiles: everyone signed in can read; you can only write your own
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select to authenticated using (true);
drop policy if exists "profiles insert own" on public.profiles;
create policy "profiles insert own" on public.profiles for insert to authenticated with check (id = (select auth.uid()));
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- routes: a shared board, anyone signed in can add, edit, strip and delete
drop policy if exists "routes read" on public.routes;
create policy "routes read" on public.routes for select to authenticated using (true);
drop policy if exists "routes insert" on public.routes;
create policy "routes insert" on public.routes for insert to authenticated with check (true);
drop policy if exists "routes update" on public.routes;
create policy "routes update" on public.routes for update to authenticated using (true) with check (true);
drop policy if exists "routes delete" on public.routes;
create policy "routes delete" on public.routes for delete to authenticated using (true);

-- ticks: everyone signed in can read all logbooks; you can only write your own
drop policy if exists "ticks read" on public.ticks;
create policy "ticks read" on public.ticks for select to authenticated using (true);
drop policy if exists "ticks insert own" on public.ticks;
create policy "ticks insert own" on public.ticks for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "ticks update own" on public.ticks;
create policy "ticks update own" on public.ticks for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "ticks delete own" on public.ticks;
create policy "ticks delete own" on public.ticks for delete to authenticated using (user_id = (select auth.uid()));

-- Live updates, so friends' climbs and new problems appear without reloading
do $$
begin
  begin alter publication supabase_realtime add table public.routes; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.ticks; exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.profiles; exception when duplicate_object then null; end;
end $$;

-- Photos of the wall: a public bucket (anyone with a photo's link can view it).
-- Signed-in climbers upload into a folder named after their user id.
insert into storage.buckets (id, name, public)
values ('photos', 'photos', true)
on conflict (id) do nothing;

drop policy if exists "photos upload own folder" on storage.objects;
create policy "photos upload own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "photos delete" on storage.objects;
create policy "photos delete" on storage.objects for delete to authenticated
  using (bucket_id = 'photos');
