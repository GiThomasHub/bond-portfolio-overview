-- Negativtests der Zugriffsregeln. Läuft in einer Transaktion und rollt am Ende zurück.
-- Aufruf: siehe scripts/test-sql.sh
begin;

create function pg_temp.as_user(u uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', u, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

create function pg_temp.expect_denied(sql text, what text) returns void language plpgsql as $$
begin
  begin
    execute sql;
  exception when insufficient_privilege then
    return; -- 42501 erwartet
  end;
  raise exception 'NICHT ABGELEHNT: %', what;
end $$;
grant execute on function pg_temp.as_user(uuid), pg_temp.expect_denied(text, text) to public;

create function pg_temp.expect_count(sql text, expected bigint, what text) returns void language plpgsql as $$
declare n bigint;
begin
  execute format('select count(*) from (%s) q', sql) into n;
  if n <> expected then raise exception '%: % statt % Zeilen', what, n, expected; end if;
end $$;
grant execute on function pg_temp.expect_count(text, bigint, text) to public;

-- ---------------------------------------------------------------------------
-- Personen anlegen, so wie es der Login-Dienst tut
-- ---------------------------------------------------------------------------
set local role supabase_auth_admin;
-- Anna: Einladung setzt invited_at erst im zweiten Schritt (Verhalten von Supabase Auth)
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000a1', 'anna@example.ch');
update auth.users set invited_at = now() where id = '00000000-0000-0000-0000-0000000000a1';
-- Beat: invited_at schon beim Anlegen gesetzt
insert into auth.users (id, email, invited_at) values ('00000000-0000-0000-0000-0000000000b2', 'beat@example.ch', now());
-- Carla: hat sich selbst registriert (falls die Sperre im Dashboard offen wäre), nie eingeladen
insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c3', 'carla@example.ch');
-- Einladung ohne E-Mail-Adresse darf den Login-Dienst nicht blockieren
insert into auth.users (id, email, invited_at) values ('00000000-0000-0000-0000-0000000000d4', null, now());
reset role;

select pg_temp.expect_count('select 1 from public.members', 2, 'Nur Eingeladene sind Mitglied');

-- ---------------------------------------------------------------------------
-- Eingeladene sehen das ganze Team
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000a1');
select pg_temp.expect_count('select 1 from public.members', 2, 'Anna sieht das ganze Team');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b2');
select pg_temp.expect_count('select 1 from public.members', 2, 'Beat sieht das ganze Team');

-- ... können aber niemanden aufnehmen, ändern oder entfernen
select pg_temp.expect_denied($q$insert into public.members (user_id, email) values ('00000000-0000-0000-0000-0000000000c3', 'carla@example.ch')$q$, 'Mitglied selbst aufnehmen');
select pg_temp.expect_denied($q$update public.members set email = 'x@example.ch'$q$, 'Mitglied ändern');
select pg_temp.expect_denied($q$delete from public.members$q$, 'Mitglied entfernen');
select pg_temp.expect_denied($q$select * from auth.users$q$, 'auth.users lesen');

-- ---------------------------------------------------------------------------
-- Nicht Eingeladene sehen nichts und können sich nicht selbst aufnehmen
-- ---------------------------------------------------------------------------
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c3');
select pg_temp.expect_count('select 1 from public.members', 0, 'Carla sieht nichts');
select pg_temp.expect_denied($q$insert into public.members (user_id, email) values (auth.uid(), 'carla@example.ch')$q$, 'Carla nimmt sich selbst auf');

-- Ohne Anmeldung: gar kein Zugriff
reset role;
select set_config('request.jwt.claims', '', true);
set local role anon;
select pg_temp.expect_denied($q$select * from public.members$q$, 'anon liest members');
select pg_temp.expect_denied($q$select app.is_member()$q$, 'anon ruft is_member auf');
reset role;

-- ---------------------------------------------------------------------------
-- Änderungen am Login wirken sofort
-- ---------------------------------------------------------------------------
set local role supabase_auth_admin;
update auth.users set email = 'anna.neu@example.ch' where id = '00000000-0000-0000-0000-0000000000a1';
delete from auth.users where id = '00000000-0000-0000-0000-0000000000b2';
reset role;
select pg_temp.expect_count($q$select 1 from public.members where email = 'anna.neu@example.ch'$q$, 1, 'Neue E-Mail-Adresse übernommen');
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b2'); -- Token noch gültig, Person gelöscht
select pg_temp.expect_count('select 1 from public.members', 0, 'Gelöschte Person sieht nichts mehr');
reset role;

-- ---------------------------------------------------------------------------
-- Wächter für alle Tabellen, auch künftige: RLS an, nichts für anon, keine offenen Funktionen
-- ---------------------------------------------------------------------------
do $$
declare r record;
begin
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relrowsecurity loop
    raise exception 'RLS fehlt auf public.%', r.relname;
  end loop;
  for r in select table_name, privilege_type, grantee from information_schema.role_table_grants
           where table_schema = 'public' and grantee in ('anon', 'PUBLIC') loop
    raise exception 'public.%: % für % erlaubt', r.table_name, r.privilege_type, r.grantee;
  end loop;
  for r in select p.oid::regprocedure::text as fn from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('public', 'app') and p.prosecdef
             and (has_function_privilege('anon', p.oid, 'execute')
                  or not coalesce(p.proconfig::text like '%search_path=%', false)) loop
    raise exception 'Funktion % ist für anon offen oder ohne festen search_path', r.fn;
  end loop;
end $$;

rollback;
select 'rls.sql OK' as result;
