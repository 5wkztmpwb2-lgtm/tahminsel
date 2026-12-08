create extension if not exists pg_cron;
create extension if not exists pg_net;

create table if not exists public.nesine_bulletin_snapshots (
  id uuid primary key default gen_random_uuid(),
  source text not null default 'nesine' check (source = 'nesine'),
  schema_version integer not null default 1 check (schema_version = 1),
  status text not null default 'capturing' check (status in ('capturing','complete','failed')),
  captured_at timestamptz not null default now(),
  bulletin_fetched_at timestamptz,
  filters_fetched_at timestamptz,
  bulletin_payload_sha256 text,
  filters_payload_sha256 text,
  fixture_count integer not null default 0 check (fixture_count >= 0),
  market_count integer not null default 0 check (market_count >= 0),
  selection_count integer not null default 0 check (selection_count >= 0),
  league_count integer not null default 0 check (league_count >= 0),
  outcome_group_filters jsonb not null default '{}'::jsonb,
  error_message text,
  created_at timestamptz not null default now()
);

create table if not exists public.nesine_fixtures (
  snapshot_id uuid not null references public.nesine_bulletin_snapshots(id) on delete cascade,
  source_event_id text not null,
  event_name text,
  fixture_date text,
  kickoff text,
  home_team text,
  away_team text,
  league_source_id text,
  league_name text,
  country text,
  raw_event_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (snapshot_id, source_event_id)
);

create table if not exists public.nesine_markets (
  snapshot_id uuid not null,
  source_event_id text not null,
  market_index integer not null check (market_index >= 0),
  source_market_id text,
  source_market_type_id text,
  source_market_record_id text,
  source_market_number text,
  market_name text,
  raw_market_name text,
  outcome_group_name text,
  category text,
  period text,
  line text,
  raw_sov text,
  raw_sov2 text,
  raw_sov3 text,
  raw_market_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (snapshot_id, source_event_id, market_index),
  foreign key (snapshot_id, source_event_id)
    references public.nesine_fixtures(snapshot_id, source_event_id) on delete cascade
);

create table if not exists public.nesine_selections (
  snapshot_id uuid not null,
  source_event_id text not null,
  market_index integer not null,
  selection_index integer not null check (selection_index >= 0),
  source_selection_id text,
  selection_name text,
  raw_odds text,
  decimal_odds numeric(12,4),
  odds_availability text not null check (odds_availability in ('open','not_opened','invalid')),
  raw_selection jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  primary key (snapshot_id, source_event_id, market_index, selection_index),
  foreign key (snapshot_id, source_event_id, market_index)
    references public.nesine_markets(snapshot_id, source_event_id, market_index) on delete cascade
);

create index if not exists nesine_snapshots_status_captured_idx
  on public.nesine_bulletin_snapshots(status, captured_at desc);
create index if not exists nesine_fixtures_snapshot_date_idx
  on public.nesine_fixtures(snapshot_id, fixture_date, kickoff);
create index if not exists nesine_fixtures_league_idx
  on public.nesine_fixtures(snapshot_id, league_source_id);
create index if not exists nesine_markets_name_idx
  on public.nesine_markets(snapshot_id, market_name);
create index if not exists nesine_markets_source_ids_idx
  on public.nesine_markets(snapshot_id, source_market_id, source_market_type_id);
create index if not exists nesine_selections_availability_idx
  on public.nesine_selections(snapshot_id, odds_availability);

alter table public.nesine_bulletin_snapshots enable row level security;
alter table public.nesine_fixtures enable row level security;
alter table public.nesine_markets enable row level security;
alter table public.nesine_selections enable row level security;

drop policy if exists "Public read Nesine snapshots" on public.nesine_bulletin_snapshots;
create policy "Public read Nesine snapshots"
  on public.nesine_bulletin_snapshots for select to anon, authenticated using (true);
drop policy if exists "Public read Nesine fixtures" on public.nesine_fixtures;
create policy "Public read Nesine fixtures"
  on public.nesine_fixtures for select to anon, authenticated using (true);
drop policy if exists "Public read Nesine markets" on public.nesine_markets;
create policy "Public read Nesine markets"
  on public.nesine_markets for select to anon, authenticated using (true);
drop policy if exists "Public read Nesine selections" on public.nesine_selections;
create policy "Public read Nesine selections"
  on public.nesine_selections for select to anon, authenticated using (true);

grant select on public.nesine_bulletin_snapshots to anon, authenticated;
grant select on public.nesine_fixtures to anon, authenticated;
grant select on public.nesine_markets to anon, authenticated;
grant select on public.nesine_selections to anon, authenticated;

create or replace view public.nesine_latest_fixtures
with (security_invoker = true) as
select f.*, s.captured_at
from public.nesine_fixtures f
join public.nesine_bulletin_snapshots s on s.id = f.snapshot_id
where s.status = 'complete'
  and s.id = (
    select id from public.nesine_bulletin_snapshots
    where status = 'complete'
    order by captured_at desc
    limit 1
  );

create or replace view public.nesine_latest_markets
with (security_invoker = true) as
select m.*, s.captured_at
from public.nesine_markets m
join public.nesine_bulletin_snapshots s on s.id = m.snapshot_id
where s.status = 'complete'
  and s.id = (
    select id from public.nesine_bulletin_snapshots
    where status = 'complete'
    order by captured_at desc
    limit 1
  );

create or replace view public.nesine_latest_selections
with (security_invoker = true) as
select x.*, s.captured_at
from public.nesine_selections x
join public.nesine_bulletin_snapshots s on s.id = x.snapshot_id
where s.status = 'complete'
  and s.id = (
    select id from public.nesine_bulletin_snapshots
    where status = 'complete'
    order by captured_at desc
    limit 1
  );

grant select on public.nesine_latest_fixtures to anon, authenticated;
grant select on public.nesine_latest_markets to anon, authenticated;
grant select on public.nesine_latest_selections to anon, authenticated;
