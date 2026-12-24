-- Team: Wer eingeladen wurde, gehört zum Team. Alle anderen sehen nichts.
--
-- Zwei Schlösser hintereinander:
--   1. Supabase Auth: Selbstregistrierung ist ausgeschaltet (docs/setup.md, Schritt 2).
--   2. Diese Migration: Zugriff auf Daten nur mit Zeile in public.members. Die Zeile entsteht nur durch eine
--      Einladung (auth.users.invited_at). Wird Schloss 1 versehentlich geöffnet, bleiben die Daten trotzdem zu.
--
-- Regel für alle späteren Tabellen: RLS an, nichts für anon, Policy über app.is_member().

create schema if not exists app;
revoke all on schema app from public, anon;
grant usage on schema app to authenticated; -- nur für app.is_member() in Policies; das Schema ist nicht über die API erreichbar

create table public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null check (char_length(email) between 3 and 320),
  created_at timestamptz not null default now()
);
comment on table public.members is 'Eingeladene Personen. Wird nur vom Trigger auf auth.users geschrieben.';

-- Ohne FORCE: is_member() liest die Tabelle als Eigentümerin, sonst würde die Policy sich selbst aufrufen.
alter table public.members enable row level security;
revoke all on public.members from public, anon, authenticated;
grant select on public.members to authenticated;

-- Gehört die angemeldete Person zum Team?
create function app.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members m where m.user_id = (select auth.uid()));
$$;
revoke all on function app.is_member() from public, anon;
grant execute on function app.is_member() to authenticated;

-- Alle im Team sehen alle im Team. Schreiben kann niemand über die API.
create policy members_select on public.members
  for select to authenticated using ((select app.is_member()));

-- Einladung → Mitglied. Supabase legt die Person an und setzt invited_at in einem zweiten Schritt,
-- deshalb reagiert der Trigger auf Insert und Update.
create function app.sync_member() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.invited_at is not null and coalesce(new.email, '') <> '' then
    insert into public.members (user_id, email) values (new.id, new.email)
    on conflict (user_id) do update set email = excluded.email;
  end if;
  return null;
end $$;
revoke all on function app.sync_member() from public, anon, authenticated;

create trigger members_sync
  after insert or update of invited_at, email on auth.users
  for each row execute function app.sync_member();
