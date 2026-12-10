-- The analysis RPC and direct team-history fallback both read the BSD archive.
-- The history index primary key is (source_id, source_event_id), so raw event IDs
-- are not globally unique. Restrict this RPC before DISTINCT ON to the same
-- provider namespace; otherwise equal IDs from different providers can collapse.

create or replace function public.tahminsel_match_history_v2(p_snapshot_id uuid,p_source_event_id text)
returns table(
 source_event_id text,league_id bigint,fetched_at timestamptz,
 home_team text,away_team text,home_team_id text,away_team_id text,
 event_date text,home_score text,away_score text,home_score_ht text,away_score_ht text,stats jsonb
)
language sql
stable
security definer
set search_path=public,pg_temp
as $$
with fixture as (
 select f.snapshot_id,f.source_event_id,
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
ranked as (
 select a.*,t.slot,
  case when public.tahminsel_normalize_team(a.home_team)=any(t.keys) then 'home' else 'away' end archive_side,
  row_number() over(
   partition by t.slot,case when public.tahminsel_normalize_team(a.home_team)=any(t.keys) then 'home' else 'away' end
   order by a.event_date desc,a.fetched_at desc,a.source_event_id desc
  ) rn
 from targets t
 join public.tahminsel_match_history_index a
  on public.tahminsel_normalize_team(a.home_team)=any(t.keys)
  or public.tahminsel_normalize_team(a.away_team)=any(t.keys)
 where a.source_id='bsd'
  and exists(select 1 from fixture f
   where f.snapshot_id=p_snapshot_id and f.source_event_id=p_source_event_id
    and f.starts_at between now()-interval '2 hours' and now()+interval '48 hours')
  and a.event_date<(select starts_at from fixture)
)
select distinct on (r.source_event_id)
 r.source_event_id::text,r.league_id,r.fetched_at,r.home_team,r.away_team,
 r.home_team_id,r.away_team_id,r.event_date::text,r.home_score::text,r.away_score::text,
 r.home_score_ht::text,r.away_score_ht::text,r.stats
from ranked r where r.rn<=12
order by r.source_event_id,r.fetched_at desc;
$$;

revoke all on function public.tahminsel_match_history_v2(uuid,text) from public,anon,authenticated;
grant execute on function public.tahminsel_match_history_v2(uuid,text) to service_role;
