-- Durable bot coupon, leg and settlement ledger.
-- This migration creates application-owned tables only; it does not read or write BSD archive data.
BEGIN;

CREATE TABLE IF NOT EXISTS tahminsel_coupons (
  coupon_id UUID PRIMARY KEY,
  mode TEXT NOT NULL CHECK (mode IN ('single', 'system')),
  stake_per_column NUMERIC(14,2) NOT NULL CHECK (stake_per_column > 0),
  multiplier INTEGER NOT NULL DEFAULT 1 CHECK (multiplier > 0),
  system_sizes JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(system_sizes) = 'array'),
  banker_leg_ids JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(banker_leg_ids) = 'array'),
  status TEXT NOT NULL DEFAULT 'prepared' CHECK (status IN ('prepared', 'pending', 'settled', 'invalid')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tahminsel_coupon_legs (
  coupon_id UUID NOT NULL REFERENCES tahminsel_coupons(coupon_id) ON DELETE CASCADE,
  leg_id TEXT NOT NULL CHECK (length(trim(leg_id)) > 0),
  market_id TEXT NOT NULL CHECK (length(trim(market_id)) > 0),
  selection_id TEXT NOT NULL CHECK (length(trim(selection_id)) > 0),
  odds NUMERIC(12,4) NOT NULL CHECK (odds >= 1),
  status TEXT NOT NULL CHECK (status IN ('won', 'lost', 'void', 'pending', 'unsupported')),
  evidence_ids JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(evidence_ids) = 'array'),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (coupon_id, leg_id)
);

CREATE TABLE IF NOT EXISTS tahminsel_coupon_settlements (
  settlement_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  coupon_id UUID NOT NULL REFERENCES tahminsel_coupons(coupon_id) ON DELETE CASCADE,
  settlement_revision TEXT NOT NULL CHECK (length(trim(settlement_revision)) > 0),
  status TEXT NOT NULL CHECK (status IN ('settled', 'pending', 'invalid')),
  outcome TEXT CHECK (outcome IN ('won', 'lost', 'refunded')),
  total_columns INTEGER,
  winning_columns INTEGER,
  losing_columns INTEGER,
  total_stake NUMERIC(14,2),
  total_return NUMERIC(14,2),
  net_profit NUMERIC(14,2),
  is_profitable BOOLEAN,
  columns JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(columns) = 'array'),
  evidence_ids JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(evidence_ids) = 'array'),
  reason TEXT NOT NULL,
  settled_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (coupon_id, settlement_revision)
);

CREATE INDEX IF NOT EXISTS tahminsel_coupons_status_created_idx
  ON tahminsel_coupons (status, created_at DESC);
CREATE INDEX IF NOT EXISTS tahminsel_coupon_settlements_coupon_time_idx
  ON tahminsel_coupon_settlements (coupon_id, settled_at DESC);

COMMIT;
