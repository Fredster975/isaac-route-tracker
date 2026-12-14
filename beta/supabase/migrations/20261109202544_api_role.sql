-- The Vercel server's own login: it can read and write the app's tables and nothing else.
-- The password is not stored here. Create the role, then set its password once in the SQL editor:
--   alter role walltime_api password '<a long random password>';
-- and put the same password in Vercel as DB_PASSWORD.
create role walltime_api login;
grant usage on schema public to walltime_api;
grant select, insert, update on public.sessions to walltime_api;
create policy walltime_api_all on public.sessions for all to walltime_api using (true) with check (true);
