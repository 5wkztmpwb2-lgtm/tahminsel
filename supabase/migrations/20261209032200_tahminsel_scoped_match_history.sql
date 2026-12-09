create or replace function public.tahminsel_normalize_team(p_name text)
returns text
language sql
immutable
parallel safe
as $$
 select regexp_replace(
   replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(
   lower(coalesce(p_name,'')),
   'á','a'),'à','a'),'é','e'),'è','e'),'í','i'),'ì','i'),'ó','o'),'ò','o'),'ú','u'),'ü','u'),
   '[^a-z0-9]+','','g'
 );
$$;

create or replace function public.tahminsel_match_history(
 p_snapshot_id uuid,
 p_source_event_id text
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
security definer
stable
set search_path = public, pg_temp
as $$
 with latest as (
  select id from public.nesine_bulletin_snapshots
  where status='complete'
  order by captured_at desc
  limit 1
 ),
 fixture as (
  select f.snapshot_id,f.source_event_id,f.home_team,f.away_team,
   public.tahminsel_normalize_team(f.home_team) home_key,
   public.tahminsel_normalize_team(f.away_team) away_key,
   (to_date(f.fixture_date,'DD.MM.YYYY')::timestamp + f.kickoff::time) at time zone 'Europe/Istanbul' starts_at
  from public.nesine_fixtures f
  where f.snapshot_id=p_snapshot_id and f.source_event_id=p_source_event_id
    and f.snapshot_id=(select id from latest)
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
    else array[home_key]
   end keys
  from fixture
  union all
  select 'away'::text,away_key,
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
    else array[away_key]
   end
  from fixture
 ),
 archive as (
  select e.source_event_id::text source_event_id,e.league_id::bigint league_id,e.fetched_at,
   e.sections->'event'->>'home_team' home_team,
   e.sections->'event'->>'away_team' away_team,
   e.sections->'event'->>'home_team_id' home_team_id,
   e.sections->'event'->>'away_team_id' away_team_id,
   e.sections->'event'->>'event_date' event_date,
   e.sections->'event'->>'home_score' home_score,
   e.sections->'event'->>'away_score' away_score,
   e.sections->'event'->>'home_score_ht' home_score_ht,
   e.sections->'event'->>'away_score_ht' away_score_ht,
   e.sections->'stats'->'stats' stats
  from public.bsd_archive_events e
  where e.match_status='finished'
    and (e.sections->'event'->>'home_score') ~ '^[0-9]+$'
    and (e.sections->'event'->>'away_score') ~ '^[0-9]+$'
    and (e.sections->'event'->>'home_team_id') ~ '^[0-9]+$'
    and (e.sections->'event'->>'away_team_id') ~ '^[0-9]+$'
    and (e.sections->'event'->>'event_date') ~ '^20[0-9]{2}-'
 ),
 ranked as (
  select a.*,t.slot,
   case when public.tahminsel_normalize_team(a.home_team)=any(t.keys) then 'home' else 'away' end archive_side,
   row_number() over(
    partition by t.slot,case when public.tahminsel_normalize_team(a.home_team)=any(t.keys) then 'home' else 'away' end
    order by a.event_date desc,a.fetched_at desc,a.source_event_id desc
   ) rn
  from targets t
  join archive a on public.tahminsel_normalize_team(a.home_team)=any(t.keys)
                or public.tahminsel_normalize_team(a.away_team)=any(t.keys)
  where exists(select 1 from fixture f where f.snapshot_id=p_snapshot_id and f.source_event_id=p_source_event_id
    and f.starts_at between now()-interval '2 hours' and now()+interval '48 hours')
 )
 select distinct on (r.source_event_id)
  r.source_event_id,r.league_id,r.fetched_at,r.home_team,r.away_team,r.home_team_id,r.away_team_id,
  r.event_date,r.home_score,r.away_score,r.home_score_ht,r.away_score_ht,r.stats
 from ranked r
 where r.rn<=12
 order by r.source_event_id,r.fetched_at desc;
$$;

revoke all on function public.tahminsel_match_history(uuid,text) from public, anon, authenticated;
grant execute on function public.tahminsel_match_history(uuid,text) to service_role;

create index if not exists bsd_archive_home_team_norm_recent_idx
on public.bsd_archive_events (
 public.tahminsel_normalize_team(sections->'event'->>'home_team'),
 (sections->'event'->>'event_date') desc
)
where match_status='finished';

create index if not exists bsd_archive_away_team_norm_recent_idx
on public.bsd_archive_events (
 public.tahminsel_normalize_team(sections->'event'->>'away_team'),
 (sections->'event'->>'event_date') desc
)
where match_status='finished';
