-- =====================================================================
--  Chroniken von Kabash – Datenbankschema für Supabase
--  Im Supabase-Dashboard: SQL Editor → New query → alles einfügen → Run
--  Das Skript kann gefahrlos mehrfach ausgeführt werden (auch über einer
--  älteren Version – fehlende Spalten werden ergänzt).
-- =====================================================================

create table if not exists game (
  id              int primary key default 1,
  title           text not null default 'Chroniken von Kabash',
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

create table if not exists buildings (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  category      text not null default '',             -- z. B. Lager, Produktion, Prestige
  levels        jsonb not null default '[]'::jsonb,   -- Ausbaustufen, Index 0 = verfallen / nicht gebaut
  level         int  not null default 0,
  status        text not null default 'normal',       -- 'normal' | 'im_bau'
  target_level  int,
  work_left     jsonb not null default '{}'::jsonb,   -- noch offene Arbeiter je Bereich
  assigned      jsonb not null default '{}'::jsonb,   -- eingeteilter Bautrupp
  staff         jsonb,                                -- zugeordnete Einwohner im Betrieb (leer = noch nicht zugeordnet)
  prod_override jsonb,                                -- angepasster Ertrag für das laufende Quartal (leer = Standard)
  paused        boolean not null default false,       -- stillgelegt
  notes         text default '',
  sort          int not null default 0,
  created_at    timestamptz not null default now()
);

create table if not exists services (
  id               uuid primary key default gen_random_uuid(),
  kind             text not null default 'dienst',      -- 'dienst' | 'verkauf'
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



create table if not exists characters (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null default 'npc',     -- 'held' (Spielercharakter) | 'npc'
  name        text not null,
  title       text default '',                 -- Amt, Profession, Rolle
  group_name  text default '',                 -- z. B. Verwaltungsbeamte, Eisenbund
  player      text default '',                 -- bei Helden: wer spielt ihn
  image       text default '',                 -- Bild-URL oder eingebettetes Bild
  notes       text default '',
  details     jsonb not null default '{}'::jsonb,   -- Titel, Heldentaten, Beschreibung
  sort        int not null default 0,
  created_at  timestamptz not null default now()
);

create table if not exists ledger (
  id      uuid primary key default gen_random_uuid(),
  name    text not null,
  amount  numeric not null default 0,          -- positiv = Einnahme, negativ = Ausgabe
  cadence text not null default 'quartal',     -- 'quartal' | 'monat' (wird ×3 gerechnet)
  note    text default '',
  active  boolean not null default true,
  sort    int not null default 0
);

-- ---------------------------------------------------------------------
--  Ergänzungen für ältere Versionen dieses Schemas
-- ---------------------------------------------------------------------
alter table buildings add column if not exists category  text  not null default '';
alter table buildings add column if not exists levels    jsonb not null default '[]'::jsonb;
alter table buildings add column if not exists work_left jsonb not null default '{}'::jsonb;
alter table buildings add column if not exists assigned  jsonb not null default '{}'::jsonb;
alter table buildings add column if not exists prod_override jsonb;
alter table buildings add column if not exists staff jsonb;
alter table buildings add column if not exists image        text default '';
alter table buildings add column if not exists description  text default '';
alter table buildings add column if not exists requirements text default '';
alter table buildings add column if not exists benefit      text default '';
alter table characters add column if not exists details jsonb not null default '{}'::jsonb;  -- Titel, Heldentaten, Beschreibung
do $$ begin
  if exists (select 1 from information_schema.columns where table_name = 'buildings' and column_name = 'type_key') then
    alter table buildings alter column type_key drop not null;
  end if;
end $$;
alter table services add column if not exists kind text not null default 'dienst';
alter table game alter column title set default 'Chroniken von Kabash';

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
  foreach t in array array['game','resources','worker_categories',
                           'buildings','characters','ledger','services','orders','journal','reports']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "lesen" on %I', t);
    execute format('drop policy if exists "schreiben" on %I', t);
    execute format('create policy "lesen" on %I for select using (true)', t);
    execute format('create policy "schreiben" on %I for all to authenticated using (true) with check (true)', t);
  end loop;
end $$;

grant usage on schema public to anon, authenticated;
grant select on game, resources, worker_categories, buildings, characters, ledger,
                services, orders, journal, reports to anon, authenticated;
grant insert, update, delete on game, resources, worker_categories, buildings, characters, ledger,
                services, orders, journal, reports to authenticated;

-- ---------------------------------------------------------------------
--  Private Einstellungen (z. B. Discord-Webhook) – NUR für Angemeldete
--  lesbar, damit niemand die Webhook-Adresse aus der Seite auslesen kann.
-- ---------------------------------------------------------------------
create table if not exists private_settings (
  key    text primary key,
  value  text not null default ''
);
alter table private_settings enable row level security;
drop policy if exists "nur angemeldet" on private_settings;
create policy "nur angemeldet" on private_settings for all to authenticated using (true) with check (true);
revoke all on private_settings from anon;
grant select, insert, update, delete on private_settings to authenticated;
