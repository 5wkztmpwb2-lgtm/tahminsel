-- Indexed archive projection for fast, repeatable match and league history reads.
create table if not exists public.tahminsel_match_history_index (
 source_id text not null,
 source_event_id bigint not null,
 league_id bigint,
 fetched_at timestamptz not null,
 home_team text not null,
 away_team text not null,
 home_team_id text not null,
 away_team_id text not null,
 event_date timestamptz not null,
 home_score integer not null,
 away_score integer not null,
 home_score_ht integer,
 away_score_ht integer,
 stats jsonb,
 primary key(source_id,source_event_id)
);

create or replace function public.tahminsel_sync_match_history_index()
returns trigger
language plpgsql
security definer
set search_path=public,pg_temp
as $$
declare
 v_event jsonb;
 v_date timestamptz;
 v_home_score integer;
 v_away_score integer;
begin
 if tg_op='DELETE' then
  delete from public.tahminsel_match_history_index
  where source_id=old.source_id and source_event_id=old.source_event_id;
  return old;
 end if;
 v_event:=coalesce(new.sections->'event','{}'::jsonb);
 if new.match_status<>'finished'
  or coalesce(v_event->>'home_team_id','') !~ '^[0-9]+$'
  or coalesce(v_event->>'away_team_id','') !~ '^[0-9]+$'
  or coalesce(v_event->>'home_score','') !~ '^[0-9]+$'
  or coalesce(v_event->>'away_score','') !~ '^[0-9]+$'
  or coalesce(v_event->>'event_date','') !~ '^20[0-9]{2}-'
  or coalesce(v_event->>'home_team','')=''
  or coalesce(v_event->>'away_team','')='' then
  delete from public.tahminsel_match_history_index
  where source_id=new.source_id and source_event_id=new.source_event_id;
  return new;
 end if;
 begin
  v_date:=(v_event->>'event_date')::timestamptz;
  v_home_score:=(v_event->>'home_score')::integer;
  v_away_score:=(v_event->>'away_score')::integer;
 exception when others then
  delete from public.tahminsel_match_history_index
  where source_id=new.source_id and source_event_id=new.source_event_id;
  return new;
 end;
 insert into public.tahminsel_match_history_index(
  source_id,source_event_id,league_id,fetched_at,home_team,away_team,home_team_id,away_team_id,
  event_date,home_score,away_score,home_score_ht,away_score_ht,stats
 ) values (
  new.source_id,new.source_event_id,new.league_id,new.fetched_at,
  v_event->>'home_team',v_event->>'away_team',v_event->>'home_team_id',v_event->>'away_team_id',
  v_date,v_home_score,v_away_score,
  case when coalesce(v_event->>'home_score_ht','') ~ '^[0-9]+$' then (v_event->>'home_score_ht')::integer else null end,
  case when coalesce(v_event->>'away_score_ht','') ~ '^[0-9]+$' then (v_event->>'away_score_ht')::integer else null end,
  new.sections->'stats'->'stats'
 )
 on conflict(source_id,source_event_id) do update set
  league_id=excluded.league_id,fetched_at=excluded.fetched_at,home_team=excluded.home_team,away_team=excluded.away_team,
  home_team_id=excluded.home_team_id,away_team_id=excluded.away_team_id,event_date=excluded.event_date,
  home_score=excluded.home_score,away_score=excluded.away_score,home_score_ht=excluded.home_score_ht,
  away_score_ht=excluded.away_score_ht,stats=excluded.stats;
 return new;
end;
$$;

drop trigger if exists trg_tahminsel_sync_match_history_index on public.bsd_archive_events;
create trigger trg_tahminsel_sync_match_history_index
after insert or update or delete on public.bsd_archive_events
for each row execute function public.tahminsel_sync_match_history_index();

insert into public.tahminsel_match_history_index(
 source_id,source_event_id,league_id,fetched_at,home_team,away_team,home_team_id,away_team_id,
 event_date,home_score,away_score,home_score_ht,away_score_ht,stats
)
select
 e.source_id,e.source_event_id,e.league_id,e.fetched_at,
 e.sections->'event'->>'home_team',e.sections->'event'->>'away_team',
 e.sections->'event'->>'home_team_id',e.sections->'event'->>'away_team_id',
 (e.sections->'event'->>'event_date')::timestamptz,
 (e.sections->'event'->>'home_score')::integer,(e.sections->'event'->>'away_score')::integer,
 case when coalesce(e.sections->'event'->>'home_score_ht','') ~ '^[0-9]+$' then (e.sections->'event'->>'home_score_ht')::integer else null end,
 case when coalesce(e.sections->'event'->>'away_score_ht','') ~ '^[0-9]+$' then (e.sections->'event'->>'away_score_ht')::integer else null end,
 e.sections->'stats'->'stats'
from public.bsd_archive_events e
where e.match_status='finished'
 and coalesce(e.sections->'event'->>'home_team_id','') ~ '^[0-9]+$'
 and coalesce(e.sections->'event'->>'away_team_id','') ~ '^[0-9]+$'
 and coalesce(e.sections->'event'->>'home_score','') ~ '^[0-9]+$'
 and coalesce(e.sections->'event'->>'away_score','') ~ '^[0-9]+$'
 and coalesce(e.sections->'event'->>'event_date','') ~ '^20[0-9]{2}-'
 and coalesce(e.sections->'event'->>'home_team','')<>''
 and coalesce(e.sections->'event'->>'away_team','')<>''
on conflict(source_id,source_event_id) do update set
 league_id=excluded.league_id,fetched_at=excluded.fetched_at,home_team=excluded.home_team,away_team=excluded.away_team,
 home_team_id=excluded.home_team_id,away_team_id=excluded.away_team_id,event_date=excluded.event_date,
 home_score=excluded.home_score,away_score=excluded.away_score,home_score_ht=excluded.home_score_ht,
 away_score_ht=excluded.away_score_ht,stats=excluded.stats;

create index if not exists tahminsel_match_history_league_date_idx
 on public.tahminsel_match_history_index(league_id,event_date desc,fetched_at desc,source_event_id desc);
create index if not exists tahminsel_match_history_global_date_idx
 on public.tahminsel_match_history_index(event_date desc,fetched_at desc,source_event_id desc);
create index if not exists tahminsel_match_history_home_name_idx
 on public.tahminsel_match_history_index(public.tahminsel_normalize_team(home_team),event_date desc);
create index if not exists tahminsel_match_history_away_name_idx
 on public.tahminsel_match_history_index(public.tahminsel_normalize_team(away_team),event_date desc);
create index if not exists tahminsel_match_history_home_id_idx
 on public.tahminsel_match_history_index(home_team_id,event_date desc);
create index if not exists tahminsel_match_history_away_id_idx
 on public.tahminsel_match_history_index(away_team_id,event_date desc);

create or replace function public.tahminsel_match_history(p_snapshot_id uuid,p_source_event_id text)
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
candidates as (
 select e.source_event_id::text,e.league_id,e.fetched_at,e.home_team,e.away_team,
  e.home_team_id,e.away_team_id,e.event_date::text,e.home_score::text,
  e.away_score::text,e.home_score_ht::text,e.away_score_ht::text,e.stats,t.slot,'home'::text archive_side
 from targets t join public.tahminsel_match_history_index e
  on public.tahminsel_normalize_team(e.home_team)=any(t.keys)
 where e.home_score is not null and e.away_score is not null and e.home_team_id ~ '^[0-9]+$' and e.away_team_id ~ '^[0-9]+$'
  and e.event_date<(select starts_at from fixture)
 union all
 select e.source_event_id::text,e.league_id,e.fetched_at,e.home_team,e.away_team,
  e.home_team_id,e.away_team_id,e.event_date::text,e.home_score::text,
  e.away_score::text,e.home_score_ht::text,e.away_score_ht::text,e.stats,t.slot,'away'::text archive_side
 from targets t join public.tahminsel_match_history_index e
  on public.tahminsel_normalize_team(e.away_team)=any(t.keys)
 where e.home_score is not null and e.away_score is not null and e.home_team_id ~ '^[0-9]+$' and e.away_team_id ~ '^[0-9]+$'
  and e.event_date<(select starts_at from fixture)
),
ranked as (
 select c.*,row_number() over(partition by c.slot,c.archive_side order by c.event_date desc,c.fetched_at desc,c.source_event_id desc) rn
 from candidates c
)
select distinct on (r.source_event_id) r.source_event_id,r.league_id,r.fetched_at,r.home_team,r.away_team,
 r.home_team_id,r.away_team_id,r.event_date,r.home_score,r.away_score,r.home_score_ht,r.away_score_ht,r.stats
from ranked r where r.rn<=12 order by r.source_event_id,r.fetched_at desc;
$$;

create or replace function public.tahminsel_league_history_v2(
 p_league_ids bigint[],p_before timestamptz,p_limit_per_league integer default 1000
)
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
 select a.source_event_id::text,a.league_id,a.fetched_at,a.home_team,a.away_team,a.home_team_id,a.away_team_id,
  a.event_date::text,a.home_score::text,a.away_score::text,a.home_score_ht::text,a.away_score_ht::text,null::jsonb
 from unnest(p_league_ids) as ids(league_id)
 cross join lateral (
  select h.* from public.tahminsel_match_history_index h
  where h.league_id=ids.league_id and h.event_date<p_before
  order by h.event_date desc,h.fetched_at desc,h.source_event_id desc
  limit least(greatest(coalesce(p_limit_per_league,1000),50),1000)
 ) a
 order by a.league_id,a.event_date desc,a.fetched_at desc;
$$;

create or replace function public.tahminsel_global_history(p_before timestamptz,p_limit integer default 1000)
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
 select e.source_event_id::text,e.league_id,e.fetched_at,e.home_team,e.away_team,e.home_team_id,e.away_team_id,
  e.event_date::text,e.home_score::text,e.away_score::text,e.home_score_ht::text,e.away_score_ht::text,e.stats
 from public.tahminsel_match_history_index e
 where e.event_date<p_before and e.home_score is not null and e.away_score is not null
 order by e.event_date desc,e.fetched_at desc,e.source_event_id desc
 limit least(greatest(coalesce(p_limit,1000),100),2000);
$$;

revoke all on public.tahminsel_match_history_index from public,anon,authenticated;
grant select,insert,update,delete on public.tahminsel_match_history_index to service_role;
revoke all on function public.tahminsel_match_history(uuid,text) from public,anon,authenticated;
grant execute on function public.tahminsel_match_history(uuid,text) to service_role;
revoke all on function public.tahminsel_league_history_v2(bigint[],timestamptz,integer) from public,anon,authenticated;
grant execute on function public.tahminsel_league_history_v2(bigint[],timestamptz,integer) to service_role;
revoke all on function public.tahminsel_global_history(timestamptz,integer) from public,anon,authenticated;
grant execute on function public.tahminsel_global_history(timestamptz,integer) to service_role;
