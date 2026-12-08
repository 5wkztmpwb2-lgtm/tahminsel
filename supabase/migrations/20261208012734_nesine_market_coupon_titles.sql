alter table public.nesine_markets
  add column if not exists market_display_name text,
  add column if not exists market_coupon_title text,
  add column if not exists market_bulten_title text,
  add column if not exists market_name_source text;
