-- Provider IDs and Tahminsel canonical IDs are separate namespaces.
create table if not exists public.tahminsel_canonical_matches (
  match_uuid uuid primary key default gen_random_uuid(),
  competition_key text not null, season_key text not null,
  home_team_id text not null, away_team_id text not null,
  kickoff_at timestamptz,
  kickoff_precision text not null default 'unknown' check (kickoff_precision in ('exact','minute','date_only','unknown')),
  match_state text not null default 'pending' check (match_state in ('pending','confirmed','quarantined')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint tahminsel_canonical_distinct_teams check (home_team_id <> away_team_id),
  constraint tahminsel_canonical_nonempty_identity check (
    btrim(competition_key) <> '' and btrim(season_key) <> '' and
    btrim(home_team_id) <> '' and btrim(away_team_id) <> ''
  ),
  constraint tahminsel_canonical_kickoff_precision check (
    kickoff_precision not in ('exact','minute') or kickoff_at is not null
  )
);
create index if not exists tahminsel_canonical_match_fixture_lookup_idx on public.tahminsel_canonical_matches (competition_key, season_key, home_team_id, away_team_id, kickoff_at);
create table if not exists public.tahminsel_source_match_identities (
  identity_uuid uuid primary key default gen_random_uuid(),
  match_uuid uuid references public.tahminsel_canonical_matches(match_uuid) on delete restrict,
  provider text not null, provider_scope text not null, provider_match_id text not null,
  provider_match_id_kind text not null default 'provider' check (provider_match_id_kind in ('provider','derived')), 
  provider_match_id_kind text not null default 'provider' check (provider_match_id_kind in ('provider','derived')),
  source_version text, provider_competition_id text, provider_season_id text,
  provider_home_team_id text, provider_away_team_id text,
  competition_key text, season_key text, home_team_id text, away_team_id text,
  kickoff_at timestamptz,
  kickoff_precision text not null default 'unknown' check (kickoff_precision in ('exact','minute','date_only','unknown')),
  identity_status text not null default 'unmatched' check (identity_status in ('unmatched','candidate','verified','quarantined')),
  evidence jsonb not null default '{}'::jsonb, reviewed_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  constraint tahminsel_source_identity_verified_has_match check (
    identity_status <> 'verified' or (
      match_uuid is not null and competition_key is not null and season_key is not null and
      home_team_id is not null and away_team_id is not null and home_team_id <> away_team_id
    )
  ),
  constraint tahminsel_source_identity_nonempty_fields check (
    btrim(provider) <> '' and btrim(provider_scope) <> '' and btrim(provider_match_id) <> ''
  ),
  constraint tahminsel_source_identity_kickoff_precision check (
    kickoff_precision not in ('exact','minute') or kickoff_at is not null
  )
);
create unique index if not exists tahminsel_source_identity_provider_scope_id_uidx on public.tahminsel_source_match_identities (lower(provider), lower(provider_scope), provider_match_id_kind, provider_match_id);
create index if not exists tahminsel_source_identity_match_idx on public.tahminsel_source_match_identities(match_uuid);
create index if not exists tahminsel_source_identity_review_queue_idx on public.tahminsel_source_match_identities(identity_status, created_at) where identity_status in ('candidate','quarantined');
alter table public.tahminsel_canonical_matches enable row level security;
alter table public.tahminsel_source_match_identities enable row level security;
revoke all on public.tahminsel_canonical_matches from public, anon, authenticated;
revoke all on public.tahminsel_source_match_identities from public, anon, authenticated;
grant select, insert, update on public.tahminsel_canonical_matches to service_role;
grant select, insert, update on public.tahminsel_source_match_identities to service_role;
