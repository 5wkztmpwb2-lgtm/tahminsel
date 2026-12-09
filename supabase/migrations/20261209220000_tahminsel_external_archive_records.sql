-- Versioned external archive snapshots remain separate from BSD records and provider IDs.
create table if not exists public.tahminsel_external_archive_records (
  archive_record_uuid uuid primary key default gen_random_uuid(),
  identity_uuid uuid not null references public.tahminsel_source_match_identities(identity_uuid) on delete restrict,
  source_version text not null,
  played_at timestamptz not null,
  home_score integer not null check (home_score >= 0),
  away_score integer not null check (away_score >= 0),
  ht_home_score integer,
  ht_away_score integer,
  statistics jsonb not null default '{}'::jsonb check (jsonb_typeof(statistics) = 'object'),
  goal_timing jsonb check (goal_timing is null or jsonb_typeof(goal_timing) = 'object'),
  normalized_record jsonb not null check (jsonb_typeof(normalized_record) = 'object'),
  authority text not null default 'secondary' check (authority = 'secondary'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tahminsel_external_archive_identity_version_uidx unique (identity_uuid, source_version),
  constraint tahminsel_external_archive_ht_pair check (
    (ht_home_score is null and ht_away_score is null) or
    (ht_home_score is not null and ht_away_score is not null and
     ht_home_score >= 0 and ht_away_score >= 0 and
     ht_home_score <= home_score and ht_away_score <= away_score)
  )
);

create index if not exists tahminsel_external_archive_played_at_idx
  on public.tahminsel_external_archive_records(played_at desc);
create index if not exists tahminsel_external_archive_identity_idx
  on public.tahminsel_external_archive_records(identity_uuid, source_version);

alter table public.tahminsel_external_archive_records enable row level security;
revoke all on public.tahminsel_external_archive_records from public, anon, authenticated;
grant select, insert, update on public.tahminsel_external_archive_records to service_role;
