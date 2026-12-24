-- Minimaler Supabase-Ersatz, damit die Regeln auf reinem Postgres getestet werden können (ohne Docker).
do $$ begin create role anon nologin; exception when duplicate_object then null; end $$;
do $$ begin create role authenticated nologin; exception when duplicate_object then null; end $$;
do $$ begin create role service_role nologin bypassrls; exception when duplicate_object then null; end $$;
-- Wie bei Supabase: der Login-Dienst schreibt auth.users, hat aber keine Rechte im Schema public
do $$ begin create role supabase_auth_admin nologin; exception when duplicate_object then null; end $$;

create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key,
  email text,
  invited_at timestamptz,
  created_at timestamptz not null default now()
);
create or replace function auth.uid() returns uuid language sql stable as
$$ select nullif(current_setting('request.jwt.claims', true)::json ->> 'sub', '')::uuid $$;

grant usage on schema auth to anon, authenticated, service_role, supabase_auth_admin;
grant select, insert, update, delete on auth.users to supabase_auth_admin;

-- Migrationen laufen bei Supabase nicht als Superuser. Mit dieser Rolle fallen fehlende Rechte im Test auf.
do $$ begin create role migrator nologin nosuperuser; exception when duplicate_object then null; end $$;
grant create, usage on schema public to migrator;
do $$ begin execute format('grant create on database %I to migrator', current_database()); end $$;
grant usage on schema auth to migrator;
grant references, trigger on auth.users to migrator;
grant usage on schema public to anon, authenticated, service_role, supabase_auth_admin;

-- Ältere Supabase-Projekte geben neue Tabellen automatisch für alle frei. Die Migration muss auch dort dicht sein.
alter default privileges for role migrator in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges for role migrator in schema public grant execute on functions to anon, authenticated, service_role;
