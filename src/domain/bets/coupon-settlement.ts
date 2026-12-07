import type { MarketSettlementResult } from "./market-settlement-dispatcher.js";

export type CouponLegStatus = "won" | "lost" | "void" | "pending" | "unsupported";

const MAX_COUPON_LEGS = 30;
const MAX_COUPON_COLUMNS = 10_000;

export interface CouponSettlementLeg {
  id: string;
  odds: number;
  status: CouponLegStatus;
}

export interface CouponSettlementBase {
  legs: readonly CouponSettlementLeg[];
  /** Stake allocated to each generated column, before the multiplier. */
  stakePerColumn: number;
  /** Nesine misli multiplier; defaults to 1. */
  multiplier?: number;
  bankerLegIds?: readonly string[];
}

export type CouponSettlementInput =
  | (CouponSettlementBase & { mode: "single"; systemSizes?: never })
  | (CouponSettlementBase & { mode: "system"; systemSizes: readonly number[] });

export interface CouponMarketSettlementLeg extends Omit<CouponSettlementLeg, "status"> {
  settlement: Pick<MarketSettlementResult, "status">;
}

export type MarketCouponSettlementInput =
  | (Omit<CouponSettlementBase, "legs"> & { legs: readonly CouponMarketSettlementLeg[]; mode: "single"; systemSizes?: never })
  | (Omit<CouponSettlementBase, "legs"> & { legs: readonly CouponMarketSettlementLeg[]; mode: "system"; systemSizes: readonly number[] });

export interface CouponSettlementColumn {
  legIds: string[];
  outcome: "won" | "lost";
  returnAmount: number;
}

export interface CouponSettlementResult {
  status: "settled" | "pending" | "invalid";
  outcome?: "won" | "lost" | "refunded";
  totalColumns?: number;
  winningColumns?: number;
  losingColumns?: number;
  totalStake?: number;
  totalReturn?: number;
  netProfit?: number;
  isProfitable?: boolean;
  columns?: CouponSettlementColumn[];
  reason: string;
}

function money(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function combinations<T>(values: readonly T[], choose: number): T[][] | null {
  if (choose < 0 || choose > values.length) return [];
  if (choose === 0) return [[]];
  const output: T[][] = [];
  let exceededLimit = false;
  const walk = (start: number, current: T[]) => {
    if (exceededLimit) return;
    if (current.length === choose) {
      if (output.length >= MAX_COUPON_COLUMNS) {
        exceededLimit = true;
        return;
      }
      output.push([...current]);
      return;
    }
    const remaining = choose - current.length;
    for (let i = start; i <= values.length - remaining; i++) {
      current.push(values[i]!);
      walk(i + 1, current);
      current.pop();
      if (exceededLimit) return;
    }
  };
  walk(0, []);
  return exceededLimit ? null : output;
}

function buildColumns(input: CouponSettlementInput): string[][] | null {
  const ids = input.legs.map(leg => leg.id);
  if (ids.length > MAX_COUPON_LEGS) return null;
  const bankers = input.bankerLegIds ?? [];
  if (new Set(bankers).size !== bankers.length || bankers.some(id => !ids.includes(id))) return null;
  if (input.mode === "single") return [ids];

  if (!Array.isArray(input.systemSizes) || input.systemSizes.length === 0 ||
    new Set(input.systemSizes).size !== input.systemSizes.length) return null;
  const nonBankers = ids.filter(id => !bankers.includes(id));
  const columns: string[][] = [];
  for (const size of input.systemSizes) {
    if (!Number.isInteger(size) || size < 1 || size > ids.length || size < bankers.length) return null;
    const chosenColumns = combinations(nonBankers, size - bankers.length);
    if (!chosenColumns || columns.length + chosenColumns.length > MAX_COUPON_COLUMNS) return null;
    for (const chosen of chosenColumns) columns.push([...bankers, ...chosen]);
  }
  return columns.length > 0 ? columns : null;
}

/**
 * Settles fixed-odds accumulators and system coupons.
 * A void leg contributes odds 1.00. Each system column is evaluated independently;
 * coupon profit/loss is determined by total return versus total stake, not by pick count.
 */
export function settleCoupon(input: CouponSettlementInput): CouponSettlementResult {
  if (!input || (input.mode !== "single" && input.mode !== "system") ||
    !Array.isArray(input.legs) || input.legs.length === 0 ||
    !Number.isFinite(input.stakePerColumn) || input.stakePerColumn <= 0 ||
    !Number.isInteger(input.multiplier ?? 1) || (input.multiplier ?? 1) < 1) {
    return { status: "invalid", reason: "coupon_identity_stake_and_multiplier_must_be_valid" };
  }

  const ids = new Set<string>();
  for (const leg of input.legs) {
    if (!leg || typeof leg.id !== "string" || !leg.id.trim() || ids.has(leg.id) ||
      !Number.isFinite(leg.odds) || leg.odds < 1 ||
      !["won", "lost", "void", "pending", "unsupported"].includes(leg.status)) {
      return { status: "invalid", reason: "coupon_leg_identity_odds_or_status_invalid" };
    }
    ids.add(leg.id);
  }

  if (input.legs.some(leg => leg.status === "pending" || leg.status === "unsupported")) {
    return { status: "pending", reason: "coupon_waits_for_every_leg_to_have_a_final_official_result" };
  }

  const columns = buildColumns(input);
  if (!columns) return { status: "invalid", reason: "coupon_system_or_banker_configuration_invalid" };

  const byId = new Map(input.legs.map(leg => [leg.id, leg]));
  const multiplier = input.multiplier ?? 1;
  const stakePerColumn = money(input.stakePerColumn * multiplier);
  const settledColumns: CouponSettlementColumn[] = columns.map(columnIds => {
    const columnLegs = columnIds.map(id => byId.get(id)!);
    const lost = columnLegs.some(leg => leg.status === "lost");
    const product = columnLegs.reduce((value, leg) => value * (leg.status === "void" ? 1 : leg.odds), 1);
    return {
      legIds: [...columnIds],
      outcome: lost ? "lost" : "won",
      returnAmount: lost ? 0 : money(stakePerColumn * product),
    };
  });

  const totalColumns = settledColumns.length;
  const rawTotalStake = stakePerColumn * totalColumns;
  const rawTotalReturn = settledColumns.reduce((sum, column) => sum + column.returnAmount, 0);
  if (!Number.isFinite(rawTotalStake) || !Number.isFinite(rawTotalReturn)) {
    return { status: "invalid", reason: "coupon_calculation_exceeds_safe_numeric_range" };
  }
  const totalStake = money(rawTotalStake);
  const totalReturn = money(rawTotalReturn);
  const netProfit = money(totalReturn - totalStake);
  const outcome = netProfit > 0 ? "won" : netProfit < 0 ? "lost" : "refunded";

  return {
    status: "settled",
    outcome,
    totalColumns,
    winningColumns: settledColumns.filter(column => column.outcome === "won").length,
    losingColumns: settledColumns.filter(column => column.outcome === "lost").length,
    totalStake,
    totalReturn,
    netProfit,
    isProfitable: netProfit > 0,
    columns: settledColumns,
    reason: "official_leg_results_and_fixed_odds_coupon_rules_evaluated",
  };
}

/** Bridges canonical market results directly into coupon-level settlement. */
export function settleMarketCoupon(input: MarketCouponSettlementInput): CouponSettlementResult {
  return settleCoupon({
    ...input,
    legs: input.legs.map(({ settlement, ...leg }) => ({ ...leg, status: settlement.status })),
  } as CouponSettlementInput);
}
