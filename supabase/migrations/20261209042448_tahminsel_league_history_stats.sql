-- Return archived match statistics in league baselines so the statistics model
-- can fall back to real historical observations when team-level samples are sparse.
create or replace function public.tahminsel_league_history(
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
with ranked as (
 select
  e.source_event_id::text source_event_id,
  e.league_id,
  e.fetched_at,
  e.home_team,
  e.away_team,
  e.home_team_id,
  e.away_team_id,
  e.event_date::text event_date,
  e.home_score::text home_score,
  e.away_score::text away_score,
  e.home_score_ht::text home_score_ht,
  e.away_score_ht::text away_score_ht,
  e.stats,
  row_number() over(
   partition by e.league_id
   order by e.event_date desc,e.fetched_at desc,e.source_event_id desc
  ) rn
 from public.tahminsel_match_history_index e
 where e.source_id='bsd'
  and e.league_id=any(p_league_ids)
  and e.event_date<p_before
  and e.home_score is not null
  and e.away_score is not null
)
select
 source_event_id,league_id,fetched_at,home_team,away_team,home_team_id,away_team_id,
 event_date,home_score,away_score,home_score_ht,away_score_ht,stats
from ranked
where rn<=least(greatest(coalesce(p_limit_per_league,1000),50),1000)
order by league_id,event_date desc,fetched_at desc;
$function$;
