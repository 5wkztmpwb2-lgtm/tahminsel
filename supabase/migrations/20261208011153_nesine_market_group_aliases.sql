alter table public.nesine_markets
  add column if not exists outcome_group_aliases text[] not null default '{}';
