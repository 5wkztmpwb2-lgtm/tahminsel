-- Idempotent, collision-aware persistence for provider identities.
-- This migration does not fetch any external source or link identities automatically.

create or replace function public.upsert_tahminsel_source_match_identity(
  p_provider text,
  p_provider_scope text,
  p_provider_match_id_kind text,
  p_provider_match_id text,
  p_source_version text default null,
  p_provider_competition_id text default null,
  p_provider_season_id text default null,
  p_provider_home_team_id text default null,
  p_provider_away_team_id text default null,
  p_competition_key text default null,
  p_season_key text default null,
  p_home_team_id text default null,
  p_away_team_id text default null,
  p_kickoff_at timestamptz default null,
  p_kickoff_precision text default 'unknown',
  p_evidence jsonb default '{}'::jsonb
)
returns table(identity_uuid uuid, identity_status text, match_uuid uuid)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_identity_uuid uuid;
  v_identity_status text;
  v_match_uuid uuid;
  v_existing public.tahminsel_source_match_identities%rowtype;
  v_conflict boolean;
  v_evidence jsonb;
begin
  if nullif(btrim(p_provider), '') is null or
     nullif(btrim(p_provider_scope), '') is null or
     nullif(btrim(p_provider_match_id), '') is null then
    raise exception 'Provider, provider scope and source match ID are required';
  end if;
  if p_provider_match_id_kind is null or p_provider_match_id_kind not in ('provider', 'derived') then
    raise exception 'Invalid provider match ID kind';
  end if;
  if p_kickoff_precision is null or p_kickoff_precision not in ('exact', 'minute', 'date_only', 'unknown') then
    raise exception 'Invalid kickoff precision';
  end if;
  if p_kickoff_precision in ('exact', 'minute') and p_kickoff_at is null then
    raise exception 'Exact/minute kickoff precision requires a timestamp';
  end if;
  if (p_competition_key is null) <> (p_season_key is null) then
    raise exception 'Competition and season mappings must be supplied together';
  end if;
  if (p_home_team_id is null) <> (p_away_team_id is null) then
    raise exception 'Home and away team mappings must be supplied together';
  end if;
  if p_home_team_id is not null and p_home_team_id = p_away_team_id then
    raise exception 'Home and away team IDs must differ';
  end if;
  if p_evidence is null then
    v_evidence := '{}'::jsonb;
  elsif jsonb_typeof(p_evidence) = 'object' then
    v_evidence := p_evidence;
  else
    raise exception 'Source evidence must be a JSON object';
  end if;

  -- First writer wins the immutable namespaced ID. Concurrent duplicates are
  -- serialized by the unique index; the loser re-reads the committed row.
  insert into public.tahminsel_source_match_identities (
    provider, provider_scope, provider_match_id_kind, provider_match_id,
    source_version, provider_competition_id, provider_season_id,
    provider_home_team_id, provider_away_team_id,
    competition_key, season_key, home_team_id, away_team_id,
    kickoff_at, kickoff_precision, evidence, identity_status
  ) values (
    btrim(p_provider), btrim(p_provider_scope), p_provider_match_id_kind, btrim(p_provider_match_id),
    p_source_version, p_provider_competition_id, p_provider_season_id,
    p_provider_home_team_id, p_provider_away_team_id,
    p_competition_key, p_season_key, p_home_team_id, p_away_team_id,
    p_kickoff_at, p_kickoff_precision, v_evidence, 'unmatched'
  )
  on conflict do nothing
  returning tahminsel_source_match_identities.identity_uuid,
            tahminsel_source_match_identities.identity_status,
            tahminsel_source_match_identities.match_uuid
  into v_identity_uuid, v_identity_status, v_match_uuid;

  if v_identity_uuid is not null then
    return query select v_identity_uuid, v_identity_status, v_match_uuid;
    return;
  end if;

  select * into v_existing
  from public.tahminsel_source_match_identities
  where lower(provider) = lower(btrim(p_provider))
    and lower(provider_scope) = lower(btrim(p_provider_scope))
    and provider_match_id_kind = p_provider_match_id_kind
    and provider_match_id = btrim(p_provider_match_id)
  for update;

  if not found then
    raise exception 'Source identity disappeared during concurrent upsert';
  end if;

  v_conflict :=
    (v_existing.provider_competition_id is not null and p_provider_competition_id is not null and v_existing.provider_competition_id is distinct from p_provider_competition_id) or
    (v_existing.provider_season_id is not null and p_provider_season_id is not null and v_existing.provider_season_id is distinct from p_provider_season_id) or
    (v_existing.provider_home_team_id is not null and p_provider_home_team_id is not null and v_existing.provider_home_team_id is distinct from p_provider_home_team_id) or
    (v_existing.provider_away_team_id is not null and p_provider_away_team_id is not null and v_existing.provider_away_team_id is distinct from p_provider_away_team_id) or
    (v_existing.competition_key is not null and p_competition_key is not null and v_existing.competition_key is distinct from p_competition_key) or
    (v_existing.season_key is not null and p_season_key is not null and v_existing.season_key is distinct from p_season_key) or
    (v_existing.home_team_id is not null and p_home_team_id is not null and v_existing.home_team_id is distinct from p_home_team_id) or
    (v_existing.away_team_id is not null and p_away_team_id is not null and v_existing.away_team_id is distinct from p_away_team_id) or
    (v_existing.kickoff_at is not null and p_kickoff_at is not null and v_existing.kickoff_at is distinct from p_kickoff_at);

  if v_conflict then
    update public.tahminsel_source_match_identities
    set identity_status = 'quarantined',
        match_uuid = null,
        reviewed_at = null,
        evidence = evidence || jsonb_build_object(
          'identity_conflict', jsonb_build_object(
            'source_version', p_source_version,
            'provider_competition_id', p_provider_competition_id,
            'provider_season_id', p_provider_season_id,
            'provider_home_team_id', p_provider_home_team_id,
            'provider_away_team_id', p_provider_away_team_id,
            'competition_key', p_competition_key,
            'season_key', p_season_key,
            'home_team_id', p_home_team_id,
            'away_team_id', p_away_team_id,
            'kickoff_at', p_kickoff_at,
            'kickoff_precision', p_kickoff_precision,
            'evidence', v_evidence
          )
        ),
        updated_at = now()
    where tahminsel_source_match_identities.identity_uuid = v_existing.identity_uuid;
  else
    update public.tahminsel_source_match_identities
    set source_version = coalesce(p_source_version, source_version),
        provider_competition_id = coalesce(provider_competition_id, p_provider_competition_id),
        provider_season_id = coalesce(provider_season_id, p_provider_season_id),
        provider_home_team_id = coalesce(provider_home_team_id, p_provider_home_team_id),
        provider_away_team_id = coalesce(provider_away_team_id, p_provider_away_team_id),
        competition_key = coalesce(competition_key, p_competition_key),
        season_key = coalesce(season_key, p_season_key),
        home_team_id = coalesce(home_team_id, p_home_team_id),
        away_team_id = coalesce(away_team_id, p_away_team_id),
        kickoff_at = coalesce(kickoff_at, p_kickoff_at),
        kickoff_precision = case
          when kickoff_precision = 'unknown' then p_kickoff_precision
          when kickoff_precision = 'date_only' and p_kickoff_precision in ('minute', 'exact') then p_kickoff_precision
          when kickoff_precision = 'minute' and p_kickoff_precision = 'exact' then 'exact'
          else kickoff_precision
        end,
        evidence = (evidence || (v_evidence - 'history')) ||
          jsonb_build_object(
            'history',
            coalesce(evidence->'history', '[]'::jsonb) ||
            coalesce(v_evidence->'history', '[]'::jsonb)
          ),
        updated_at = now()
    where tahminsel_source_match_identities.identity_uuid = v_existing.identity_uuid;
  end if;

  return query
  select s.identity_uuid, s.identity_status, s.match_uuid
  from public.tahminsel_source_match_identities s
  where s.identity_uuid = v_existing.identity_uuid;
end;
$$;

create or replace function public.verify_tahminsel_source_match_identity(
  p_identity_uuid uuid,
  p_match_uuid uuid,
  p_review_evidence jsonb
)
returns table(identity_uuid uuid, identity_status text, match_uuid uuid)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_identity public.tahminsel_source_match_identities%rowtype;
  v_match public.tahminsel_canonical_matches%rowtype;
begin
  if p_review_evidence is null or jsonb_typeof(p_review_evidence) <> 'object' or p_review_evidence = '{}'::jsonb then
    raise exception 'Manual verification requires non-empty review evidence';
  end if;

  select * into v_identity
  from public.tahminsel_source_match_identities
  where tahminsel_source_match_identities.identity_uuid = p_identity_uuid
  for update;
  if not found then raise exception 'Source identity not found'; end if;
  if v_identity.identity_status = 'quarantined' then
    raise exception 'Quarantined source identity must be resolved before verification';
  end if;
  if v_identity.match_uuid is not null and v_identity.match_uuid <> p_match_uuid then
    raise exception 'Source identity is already linked to another canonical match';
  end if;

  select * into v_match
  from public.tahminsel_canonical_matches
  where tahminsel_canonical_matches.match_uuid = p_match_uuid
  for update;
  if not found then raise exception 'Canonical match not found'; end if;
  if v_match.match_state <> 'confirmed' then
    raise exception 'Canonical match must be explicitly confirmed before linking';
  end if;
  if v_identity.competition_key is null or v_identity.season_key is null or
     v_identity.home_team_id is null or v_identity.away_team_id is null or
     v_identity.competition_key <> v_match.competition_key or
     v_identity.season_key <> v_match.season_key or
     v_identity.home_team_id <> v_match.home_team_id or
     v_identity.away_team_id <> v_match.away_team_id then
    raise exception 'Source identity does not exactly match canonical competition, season and ordered teams';
  end if;
  if v_identity.kickoff_precision = 'exact' and v_identity.kickoff_at is distinct from v_match.kickoff_at then
    raise exception 'Exact source kickoff does not match canonical kickoff';
  end if;
  if v_identity.kickoff_precision = 'minute' and
     date_trunc('minute', v_identity.kickoff_at) is distinct from date_trunc('minute', v_match.kickoff_at) then
    raise exception 'Minute-precision source kickoff does not match canonical kickoff';
  end if;
  if v_identity.kickoff_precision in ('date_only', 'unknown') and
     p_review_evidence->>'manual_override' is distinct from 'true' then
    raise exception 'Date-only/unknown kickoff requires explicit manual_override review evidence';
  end if;

  update public.tahminsel_source_match_identities
  set match_uuid = p_match_uuid,
      identity_status = 'verified',
      evidence = evidence || p_review_evidence,
      reviewed_at = now(),
      updated_at = now()
  where tahminsel_source_match_identities.identity_uuid = p_identity_uuid;

  return query
  select s.identity_uuid, s.identity_status, s.match_uuid
  from public.tahminsel_source_match_identities s
  where s.identity_uuid = p_identity_uuid;
end;
$$;

revoke all on function public.upsert_tahminsel_source_match_identity(text,text,text,text,text,text,text,text,text,text,text,text,text,timestamptz,text,jsonb) from public, anon, authenticated;
revoke all on function public.verify_tahminsel_source_match_identity(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.upsert_tahminsel_source_match_identity(text,text,text,text,text,text,text,text,text,text,text,text,text,timestamptz,text,jsonb) to service_role;
grant execute on function public.verify_tahminsel_source_match_identity(uuid,uuid,jsonb) to service_role;
