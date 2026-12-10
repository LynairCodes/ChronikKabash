-- =====================================================================
--  Lehen Kabash – Datenbankschema für Supabase
--  Im Supabase-Dashboard: SQL Editor → New query → alles einfügen → Run
-- =====================================================================

create table if not exists game (
  id              int primary key default 1,
  title           text not null default 'Lehen Kabash',
  year            int  not null default 1020,
  quarter         int  not null default 1 check (quarter between 1 and 4),
  start_snapshot  jsonb not null default '{}'::jsonb,   -- Bestände zu Quartalsbeginn
  updated_at      timestamptz not null default now()
);

create table if not exists resources (
  key     text primary key,
  name    text not null,
  unit    text default '',
  amount  numeric not null default 0,
  sort    int not null default 0
);

create table if not exists worker_categories (
  key    text primary key,
  name   text not null,
  total  int not null default 0,
  wage   numeric not null default 0,      -- Dukaten pro Arbeitskraft und Quartal
  sort   int not null default 0
);

create table if not exists building_types (
  key          text primary key,
  name         text not null,
  description  text default '',
  levels       jsonb not null default '[]'::jsonb,  -- Ausbaustufen, Index 0 = verfallen/unbebaut
  sort         int not null default 0
);

create table if not exists buildings (
  id            uuid primary key default gen_random_uuid(),
  type_key      text not null,
  name          text not null,
  level         int  not null default 0,
  status        text not null default 'normal',   -- 'normal' | 'im_bau'
  target_level  int,
  progress      int  not null default 0,          -- abgeschlossene Bauquartale
  paused        boolean not null default false,   -- stillgelegt
  notes         text default '',
  sort          int not null default 0,
  created_at    timestamptz not null default now()
);

create table if not exists services (
  id               uuid primary key default gen_random_uuid(),
  provider         text default '',
  name             text not null,
  description      text default '',
  input            jsonb not null default '{}'::jsonb,   -- Kosten je Einheit
  output           jsonb not null default '{}'::jsonb,   -- Ertrag je Einheit
  max_per_quarter  int,
  active           boolean not null default true,
  sort             int not null default 0
);

create table if not exists orders (
  id          uuid primary key default gen_random_uuid(),
  year        int not null,
  quarter     int not null,
  service_id  uuid,
  quantity    int not null default 1,
  status      text not null default 'geplant',   -- 'geplant' | 'ausgeführt' | 'abgelehnt'
  note        text default '',
  created_at  timestamptz not null default now()
);

create table if not exists journal (
  id          uuid primary key default gen_random_uuid(),
  year        int not null,
  quarter     int not null,
  kind        text not null default 'notiz',     -- 'buchung' | 'bau' | 'personal' | 'notiz'
  text        text default '',
  changes     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);

create table if not exists reports (
  id          uuid primary key default gen_random_uuid(),
  year        int not null,
  quarter     int not null,
  data        jsonb not null,
  created_at  timestamptz not null default now(),
  unique (year, quarter)
);

-- ---------------------------------------------------------------------
--  Zugriffsrechte (Row Level Security)
--  • Lesen: jede*r mit dem Link (praktisch zum Teilen mit der Gruppe)
--  • Schreiben: nur angemeldete Nutzer*innen
--  Danach in Authentication → Sign In / Providers die Registrierung
--  ("Allow new users to sign up") AUSSCHALTEN und dich selbst unter
--  Authentication → Users → "Add user" anlegen.
--
--  Soll niemand ohne Login lesen können: in der Schleife unten
--  "for select using (true)" durch "for select to authenticated using (true)" ersetzen.
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['game','resources','worker_categories','building_types',
                           'buildings','services','orders','journal','reports']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "lesen" on %I', t);
    execute format('drop policy if exists "schreiben" on %I', t);
    execute format('create policy "lesen" on %I for select using (true)', t);
    execute format('create policy "schreiben" on %I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

grant usage on schema public to anon, authenticated;
grant select on game, resources, worker_categories, building_types, buildings,
                services, orders, journal, reports to anon, authenticated;
grant insert, update, delete on game, resources, worker_categories, building_types, buildings,
                services, orders, journal, reports to authenticated;
