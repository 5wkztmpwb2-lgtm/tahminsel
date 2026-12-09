-- Keep per-match history reads index-backed and avoid timestamp casts on the
-- indexed ISO-8601 event_date text (the archive stores UTC +00:00 timestamps).
create or replace function public.tahminsel_match_history(p_snapshot_id uuid,p_source_event_id text)
returns table(source_event_id text,league_id bigint,fetched_at timestamptz,home_team text,away_team text,home_team_id text,away_team_id text,event_date text,home_score text,away_score text,home_score_ht text,away_score_ht text,stats jsonb)
language sql stable security definer set search_path=public,pg_temp
as $function$
with fixture as (
 select f.snapshot_id,f.source_event_id,f.home_team,f.away_team,
  public.tahminsel_normalize_team(f.home_team) home_key,
  public.tahminsel_normalize_team(f.away_team) away_key,
  (to_date(f.fixture_date,'DD.MM.YYYY')::timestamp+f.kickoff::time) at time zone 'Europe/Istanbul' starts_at
 from public.nesine_fixtures f
 where f.snapshot_id=p_snapshot_id and f.source_event_id=p_source_event_id
 and exists(select 1 from public.nesine_bulletin_snapshots s where s.id=p_snapshot_id and s.status='complete')
),
targets as (
 select 'home'::text slot,home_key team_key,
  case home_key
   when 'bdortmund' then array['bdortmund','borussiadortmund']
   when 'atlmadrid' then array['atlmadrid','atleticomadrid','atleticodemadrid']
   when 'como1907' then array['como1907','como']
   when 'liverpool' then array['liverpool','liverpoolfc']
   when 'stuttgart' then array['stuttgart','vfbstuttgart']
   when 'sbratislava' then array['sbratislava','slovanbratislava']
   when 'shakhtard' then array['shakhtard','shakhtardonetsk']
   when 'bodoglimt' then array['bodoglimt','fkbodoglimt']
   when 'lask' then array['lask','lasklinz']
   when 'psv' then array['psv','psveindhoven']
   when 'porto' then array['porto','fcporto']
   else array[home_key] end keys from fixture
 union all
 select 'away',away_key,
  case away_key
   when 'bdortmund' then array['bdortmund','borussiadortmund']
   when 'atlmadrid' then array['atlmadrid','atleticomadrid','atleticodemadrid']
   when 'como1907' then array['como1907','como']
   when 'liverpool' then array['liverpool','liverpoolfc']
   when 'stuttgart' then array['stuttgart','vfbstuttgart']
   when 'sbratislava' then array['sbratislava','slovanbratislava']
   when 'shakhtard' then array['shakhtard','shakhtardonetsk']
   when 'bodoglimt' then array['bodoglimt','fkbodoglimt']
   when 'lask' then array['lask','lasklinz']
   when 'psv' then array['psv','psveindhoven']
   when 'porto' then array['porto','fcporto']
   else array[away_key] end from fixture
),
candidates as (
 select e.source_event_id::text source_event_id,e.league_id::bigint league_id,e.fetched_at,
  e.sections->'event'->>'home_team' home_team,e.sections->'event'->>'away_team' away_team,
  e.sections->'event'->>'home_team_id' home_team_id,e.sections->'event'->>'away_team_id' away_team_id,
  e.sections->'event'->>'event_date' event_date,e.sections->'event'->>'home_score' home_score,
  e.sections->'event'->>'away_score' away_score,e.sections->'event'->>'home_score_ht' home_score_ht,
  e.sections->'event'->>'away_score_ht' away_score_ht,e.sections->'stats'->'stats' stats,
  t.slot, 'home'::text archive_side
 from targets t join public.bsd_archive_events e
  on public.tahminsel_normalize_team(e.sections->'event'->>'home_team')=any(t.keys)
 where e.match_status='finished' and (e.sections->'event'->>'event_date')~'^20[0-9]{2}-'
 and (e.sections->'event'->>'home_score')~'^[0-9]+$' and (e.sections->'event'->>'away_score')~'^[0-9]+$'
 and (e.sections->'event'->>'home_team_id')~'^[0-9]+$' and (e.sections->'event'->>'away_team_id')~'^[0-9]+$'
 union all
 select e.source_event_id::text,e.league_id::bigint,e.fetched_at,
  e.sections->'event'->>'home_team',e.sections->'event'->>'away_team',
  e.sections->'event'->>'home_team_id',e.sections->'event'->>'away_team_id',
  e.sections->'event'->>'event_date',e.sections->'event'->>'home_score',
  e.sections->'event'->>'away_score',e.sections->'event'->>'home_score_ht',
  e.sections->'event'->>'away_score_ht',e.sections->'stats'->'stats',
  t.slot,'away'::text
 from targets t join public.bsd_archive_events e
  on public.tahminsel_normalize_team(e.sections->'event'->>'away_team')=any(t.keys)
 where e.match_status='finished' and (e.sections->'event'->>'event_date')~'^20[0-9]{2}-'
 and (e.sections->'event'->>'home_score')~'^[0-9]+$' and (e.sections->'event'->>'away_score')~'^[0-9]+$'
 and (e.sections->'event'->>'home_team_id')~'^[0-9]+$' and (e.sections->'event'->>'away_team_id')~'^[0-9]+$'
),
ranked as (
 select c.*,row_number() over(partition by c.slot,c.archive_side order by c.event_date desc,c.fetched_at desc,c.source_event_id desc) rn
 from candidates c
 where exists(select 1 from fixture f where f.starts_at between now()-interval '2 hours' and now()+interval '48 hours')
)
select distinct on (r.source_event_id) r.source_event_id,r.league_id,r.fetched_at,r.home_team,r.away_team,
 r.home_team_id,r.away_team_id,r.event_date,r.home_score,r.away_score,r.home_score_ht,r.away_score_ht,r.stats
from ranked r where r.rn<=12 order by r.source_event_id,r.fetched_at desc;
$function$;

create or replace function public.tahminsel_league_history(p_league_ids bigint[],p_before timestamptz,p_limit_per_league integer default 1000)
returns table(source_event_id text,league_id bigint,fetched_at timestamptz,home_team text,away_team text,home_team_id text,away_team_id text,event_date text,home_score text,away_score text,home_score_ht text,away_score_ht text,stats jsonb)
language sql stable security definer set search_path=public,pg_temp
as $function$
with ranked as (
 select e.source_event_id::text source_event_id,e.league_id::bigint league_id,e.fetched_at,
  e.sections->'event'->>'home_team' home_team,e.sections->'event'->>'away_team' away_team,
  e.sections->'event'->>'home_team_id' home_team_id,e.sections->'event'->>'away_team_id' away_team_id,
  e.sections->'event'->>'event_date' event_date,e.sections->'event'->>'home_score' home_score,
  e.sections->'event'->>'away_score' away_score,e.sections->'event'->>'home_score_ht' home_score_ht,
  e.sections->'event'->>'away_score_ht' away_score_ht,
  row_number() over(partition by e.league_id order by e.sections->'event'->>'event_date' desc,e.fetched_at desc,e.source_event_id desc) rn
 from public.bsd_archive_events e
 where e.match_status='finished' and e.league_id=any(p_league_ids)
 and (e.sections->'event'->>'event_date')~'^20[0-9]{2}-'
 and (e.sections->'event'->>'event_date') < to_char(p_before at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS')||'+00:00'
 and (e.sections->'event'->>'home_score')~'^[0-9]+$' and (e.sections->'event'->>'away_score')~'^[0-9]+$'
 and (e.sections->'event'->>'home_team_id')~'^[0-9]+$' and (e.sections->'event'->>'away_team_id')~'^[0-9]+$'
)
select r.source_event_id,r.league_id,r.fetched_at,r.home_team,r.away_team,r.home_team_id,r.away_team_id,
 r.event_date,r.home_score,r.away_score,r.home_score_ht,r.away_score_ht,null::jsonb
from ranked r where r.rn<=least(greatest(coalesce(p_limit_per_league,1000),50),1000)
order by r.league_id,r.event_date desc,r.fetched_at desc;
$function$;

-- The live prediction Edge Function consumes the indexed v2 history path.
-- Keep its latest-snapshot guard and use the timestamp index for global fallback.
create or replace function public.tahminsel_match_history_v2(p_snapshot_id uuid,p_source_event_id text)
returns table(source_event_id text,league_id bigint,fetched_at timestamptz,home_team text,away_team text,home_team_id text,away_team_id text,event_date text,home_score text,away_score text,home_score_ht text,away_score_ht text,stats jsonb)
language sql stable security definer set search_path=public,pg_temp
as $function$
with latest as (
 select id from public.nesine_bulletin_snapshots where status='complete' order by captured_at desc limit 1
),
fixture as (
 select f.snapshot_id,f.source_event_id,public.tahminsel_normalize_team(f.home_team) home_key,
  public.tahminsel_normalize_team(f.away_team) away_key,
  (to_date(f.fixture_date,'DD.MM.YYYY')::timestamp+f.kickoff::time) at time zone 'Europe/Istanbul' starts_at
 from public.nesine_fixtures f
 where f.snapshot_id=p_snapshot_id and f.source_event_id=p_source_event_id and f.snapshot_id=(select id from latest)
),
targets as (
 select 'home'::text slot,home_key,
  case home_key
   when 'bdortmund' then array['bdortmund','borussiadortmund'] when 'atlmadrid' then array['atlmadrid','atleticomadrid','atleticodemadrid']
   when 'como1907' then array['como1907','como'] when 'liverpool' then array['liverpool','liverpoolfc']
   when 'stuttgart' then array['stuttgart','vfbstuttgart'] when 'sbratislava' then array['sbratislava','slovanbratislava']
   when 'shakhtard' then array['shakhtard','shakhtardonetsk'] when 'bodoglimt' then array['bodoglimt','fkbodoglimt']
   when 'lask' then array['lask','lasklinz'] when 'psv' then array['psv','psveindhoven']
   when 'porto' then array['porto','fcporto'] else array[home_key] end keys from fixture
 union all
 select 'away',away_key,
  case away_key
   when 'bdortmund' then array['bdortmund','borussiadortmund'] when 'atlmadrid' then array['atlmadrid','atleticomadrid','atleticodemadrid']
   when 'como1907' then array['como1907','como'] when 'liverpool' then array['liverpool','liverpoolfc']
   when 'stuttgart' then array['stuttgart','vfbstuttgart'] when 'sbratislava' then array['sbratislava','slovanbratislava']
   when 'shakhtard' then array['shakhtard','shakhtardonetsk'] when 'bodoglimt' then array['bodoglimt','fkbodoglimt']
   when 'lask' then array['lask','lasklinz'] when 'psv' then array['psv','psveindhoven']
   when 'porto' then array['porto','fcporto'] else array[away_key] end from fixture
),
candidates as (
 select e.source_event_id::text source_event_id,e.league_id,e.fetched_at,e.home_team,e.away_team,e.home_team_id,e.away_team_id,
  e.event_date::text event_date,e.home_score::text home_score,e.away_score::text away_score,
  e.home_score_ht::text home_score_ht,e.away_score_ht::text away_score_ht,e.stats,t.slot,'home'::text archive_side
 from targets t join public.tahminsel_match_history_index e on public.tahminsel_normalize_team(e.home_team)=any(t.keys)
 where e.home_score is not null and e.away_score is not null and e.home_team_id~'^[0-9]+$' and e.away_team_id~'^[0-9]+$'
 and e.event_date<(select starts_at from fixture)
 union all
 select e.source_event_id::text,e.league_id,e.fetched_at,e.home_team,e.away_team,e.home_team_id,e.away_team_id,
  e.event_date::text,e.home_score::text,e.away_score::text,e.home_score_ht::text,e.away_score_ht::text,e.stats,t.slot,'away'::text
 from targets t join public.tahminsel_match_history_index e on public.tahminsel_normalize_team(e.away_team)=any(t.keys)
 where e.home_score is not null and e.away_score is not null and e.home_team_id~'^[0-9]+$' and e.away_team_id~'^[0-9]+$'
 and e.event_date<(select starts_at from fixture)
),
ranked as (
 select c.*,row_number() over(partition by c.slot,c.archive_side order by c.event_date desc,c.fetched_at desc,c.source_event_id desc) rn
 from candidates c
)
select distinct on(r.source_event_id) r.source_event_id,r.league_id,r.fetched_at,r.home_team,r.away_team,r.home_team_id,r.away_team_id,
 r.event_date,r.home_score,r.away_score,r.home_score_ht,r.away_score_ht,r.stats
from ranked r where r.rn<=12 order by r.source_event_id,r.fetched_at desc;
$function$;

create or replace function public.tahminsel_global_history(p_before timestamptz,p_limit integer default 1000)
returns table(source_event_id text,league_id bigint,fetched_at timestamptz,home_team text,away_team text,home_team_id text,away_team_id text,event_date text,home_score text,away_score text,home_score_ht text,away_score_ht text,stats jsonb)
language sql stable security definer set search_path=public,pg_temp
as $function$
 select e.source_event_id::text,e.league_id,e.fetched_at,e.home_team,e.away_team,e.home_team_id,e.away_team_id,
  e.event_date::text,e.home_score::text,e.away_score::text,e.home_score_ht::text,e.away_score_ht::text,e.stats
 from public.tahminsel_match_history_index e
 where e.event_date<p_before and e.home_score is not null and e.away_score is not null
 order by e.event_date desc,e.fetched_at desc,e.source_event_id desc
 limit least(greatest(coalesce(p_limit,1000),100),2000);
$function$;
