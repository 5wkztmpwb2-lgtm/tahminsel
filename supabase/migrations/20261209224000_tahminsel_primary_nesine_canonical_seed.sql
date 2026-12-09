-- The primary Nesine fixture identity seeds Tahminsel's own canonical UUID.
-- Other providers remain unmatched until the explicit verification RPC is used.

alter table public.tahminsel_canonical_matches
  add column if not exists primary_source_identity_uuid uuid
  references public.tahminsel_source_match_identities(identity_uuid) on delete restrict;

create unique index if not exists tahminsel_canonical_primary_source_identity_uidx
  on public.tahminsel_canonical_matches(primary_source_identity_uuid)
  where primary_source_identity_uuid is not null;

create or replace function public.create_tahminsel_canonical_match_from_nesine_identity(
  p_identity_uuid uuid
)
returns table(match_uuid uuid, identity_uuid uuid, identity_status text)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_identity public.tahminsel_source_match_identities%rowtype;
  v_match_uuid uuid;
  v_existing_primary_identity uuid;
begin
  select * into v_identity
  from public.tahminsel_source_match_identities
  where tahminsel_source_match_identities.identity_uuid = p_identity_uuid
  for update;

  if not found then raise exception 'Nesine source identity not found'; end if;
  if v_identity.provider <> 'nesine' or v_identity.provider_match_id_kind <> 'provider' then
    raise exception 'Only provider-issued Nesine event IDs may seed canonical matches';
  end if;
  if v_identity.identity_status = 'quarantined' then
    raise exception 'Quarantined Nesine identity cannot seed a canonical match';
  end if;
  if v_identity.match_uuid is not null then
    select c.primary_source_identity_uuid into v_existing_primary_identity
    from public.tahminsel_canonical_matches c
    where c.match_uuid = v_identity.match_uuid;
    if v_existing_primary_identity = p_identity_uuid then
      return query select v_identity.match_uuid, v_identity.identity_uuid, v_identity.identity_status;
      return;
    end if;
    raise exception 'Nesine source identity is already linked to a non-primary canonical match';
  end if;
  if v_identity.identity_status <> 'unmatched' then
    raise exception 'Only an unmatched primary Nesine identity may seed a canonical match';
  end if;
  if v_identity.provider_match_id !~ '^[0-9]{5,12}$' or
     v_identity.competition_key is null or v_identity.season_key is null or
     v_identity.home_team_id is null or v_identity.away_team_id is null or
     v_identity.home_team_id = v_identity.away_team_id or
     v_identity.kickoff_at is null or v_identity.kickoff_precision not in ('exact','minute') then
    raise exception 'Nesine identity is missing exact competition, season, ordered teams or UTC kickoff';
  end if;
  if v_identity.evidence->>'sourceUrl' is distinct from
       ('https://www.nesine.com/iddaa/futbol?code=' || v_identity.provider_match_id) or
     coalesce(v_identity.evidence->>'observedAt','') !~ '^20[0-9]{2}-[0-9]{2}-[0-9]{2}$' then
    raise exception 'Nesine identity requires its matching public fixture URL and observation date';
  end if;

  insert into public.tahminsel_canonical_matches (
    competition_key, season_key, home_team_id, away_team_id,
    kickoff_at, kickoff_precision, match_state, primary_source_identity_uuid
  ) values (
    v_identity.competition_key, v_identity.season_key, v_identity.home_team_id, v_identity.away_team_id,
    v_identity.kickoff_at, v_identity.kickoff_precision, 'confirmed', p_identity_uuid
  )
  on conflict (primary_source_identity_uuid) where primary_source_identity_uuid is not null
  do nothing
  returning tahminsel_canonical_matches.match_uuid into v_match_uuid;

  if v_match_uuid is null then
    select c.match_uuid into v_match_uuid
    from public.tahminsel_canonical_matches c
    where c.primary_source_identity_uuid = p_identity_uuid;
  end if;
  if v_match_uuid is null then raise exception 'Canonical Nesine match seed failed'; end if;

  update public.tahminsel_source_match_identities
  set match_uuid = v_match_uuid,
      identity_status = 'verified',
      reviewed_at = now(),
      evidence = evidence || jsonb_build_object(
        'primary_source_seed', jsonb_build_object(
          'provider', 'nesine',
          'seeded_at', now(),
          'source_url', v_identity.evidence->>'sourceUrl',
          'observed_at', v_identity.evidence->>'observedAt'
        )
      ),
      updated_at = now()
  where tahminsel_source_match_identities.identity_uuid = p_identity_uuid;

  return query
  select s.match_uuid, s.identity_uuid, s.identity_status
  from public.tahminsel_source_match_identities s
  where s.identity_uuid = p_identity_uuid;
end;
$$;

revoke all on function public.create_tahminsel_canonical_match_from_nesine_identity(uuid) from public, anon, authenticated;
grant execute on function public.create_tahminsel_canonical_match_from_nesine_identity(uuid) to service_role;
