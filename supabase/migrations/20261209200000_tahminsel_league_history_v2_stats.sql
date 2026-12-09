-- The production analysis function calls this v2 RPC (not the legacy league_history).
-- Return archived statistics so the league-level fallback can evaluate corners,
-- shots, cards and other supported match-stat markets.
create or replace function public.tahminsel_league_history_v2(
 p_league_ids bigint[],
 p_before timestamptz,
 p_limit_per_league integer default 1000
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
set search_path=public,pg_temp
as $function$
 select a.source_event_id::text,a.league_id,a.fetched_at,a.home_team,a.away_team,
  a.home_team_id,a.away_team_id,a.event_date::text,a.home_score::text,a.away_score::text,
  a.home_score_ht::text,a.away_score_ht::text,a.stats
 from unnest(p_league_ids) as ids(league_id)
 cross join lateral (
  select h.* from public.tahminsel_match_history_index h
  where h.league_id=ids.league_id and h.event_date<p_before
   and h.home_score is not null and h.away_score is not null
  order by h.event_date desc,h.fetched_at desc,h.source_event_id desc
  limit least(greatest(coalesce(p_limit_per_league,1000),50),1000)
 ) a
 order by a.league_id,a.event_date desc,a.fetched_at desc;
$function$;
