-- Supabase exposes every table in the `public` schema through its REST API
-- (PostgREST), reachable with the project's non-secret "anon" key. These
-- tables are only for the Shroo server, which connects directly as the
-- database owner (and so bypasses RLS). Turning row-level security on with
-- no policies denies the anon and authenticated API roles everything.
alter table catalog_products enable row level security;
alter table ingest_runs enable row level security;
alter table schema_migrations enable row level security;

-- Belt and braces: no API role may touch them at all.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    revoke all on catalog_products, ingest_runs, schema_migrations from anon;
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    revoke all on catalog_products, ingest_runs, schema_migrations from authenticated;
  end if;
end $$;
