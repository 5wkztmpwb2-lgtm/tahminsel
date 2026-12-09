drop function if exists public.tahminsel_league_history(bigint[],timestamptz,integer);

create or replace function public.tahminsel_global_history(
  p_before timestamptz,
  p_limit integer default 1000
)
returns table(
  source_event_id text,
  league_id bigint,
  fetched_at timestamptz,
  home_team text,
  away_team text,
  home_team_id text,
  away_team_id text,
  event_date text,
  home_score text,
  away_score text,
  home_score_ht text,
  away_score_ht text,
  stats jsonb
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select
    e.source_event_id::text,
    e.league_id::bigint,
    e.fetched_at,
    e.sections->'event'->>'home_team',
    e.sections->'event'->>'away_team',
    e.sections->'event'->>'home_team_id',
    e.sections->'event'->>'away_team_id',
    e.sections->'event'->>'event_date',
    e.sections->'event'->>'home_score',
    e.sections->'event'->>'away_score',
    e.sections->'event'->>'home_score_ht',
    e.sections->'event'->>'away_score_ht',
    null::jsonb
  from public.bsd_archive_events e
  where e.match_status = 'finished'
    and (e.sections->'event'->>'event_date') ~ '^20[0-9]{2}-'
    and (e.sections->'event'->>'event_date')::timestamptz < p_before
    and (e.sections->'event'->>'home_score') ~ '^[0-9]+$'
    and (e.sections->'event'->>'away_score') ~ '^[0-9]+$'
    and (e.sections->'event'->>'home_team_id') ~ '^[0-9]+$'
    and (e.sections->'event'->>'away_team_id') ~ '^[0-9]+$'
  order by (e.sections->'event'->>'event_date')::timestamptz desc,
           e.fetched_at desc,e.source_event_id desc
  limit least(greatest(coalesce(p_limit,1000),100),2000);
$$;

revoke all on function public.tahminsel_global_history(timestamptz,integer) from public,anon,authenticated;
grant execute on function public.tahminsel_global_history(timestamptz,integer) to service_role;
