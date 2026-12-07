import type { CouponLegStatus, CouponSettlementResult } from "./coupon-settlement.js";

export interface CouponLedgerExecutor {
  query(sql: string, values?: readonly unknown[]): Promise<unknown>;
  transaction<T>(work: (transactionExecutor: CouponLedgerExecutor) => Promise<T>): Promise<T>;
}

export interface CouponLedgerLegInput {
  id: string;
  marketId: string;
  selectionId: string;
  odds: number;
  status: CouponLegStatus;
  evidenceIds?: readonly string[];
}

export interface CouponLedgerRecordInput {
  couponId: string;
  mode: "single" | "system";
  stakePerColumn: number;
  multiplier?: number;
  systemSizes?: readonly number[];
  bankerLegIds?: readonly string[];
  legs: readonly CouponLedgerLegInput[];
}

export interface CouponLedgerSettlementInput {
  couponId: string;
  /** Stable provider/result revision; same revision must always mean identical settlement. */
  settlementRevision: string;
  settledAt: string;
  evidenceIds: readonly string[];
  result: CouponSettlementResult;
}

export interface CouponLedgerPersistence {
  saveCoupon(input: CouponLedgerRecordInput): Promise<void>;
  saveSettlement(input: CouponLedgerSettlementInput): Promise<"inserted" | "already-recorded">;
}

function rowsFrom<T>(result: unknown): T[] {
  if (!result || typeof result !== "object" || !("rows" in result) ||
      !Array.isArray((result as { rows: unknown }).rows)) {
    throw new Error("Coupon ledger executor must return a { rows } query result");
  }
  return (result as { rows: T[] }).rows;
}

function assertUuid(value: string): void {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
    throw new Error("couponId must be a valid UUID");
  }
}

function assertStringList(values: readonly string[], label: string): void {
  if (values.some(value => typeof value !== "string" || !value.trim()) ||
      new Set(values).size !== values.length) {
    throw new Error(`${label} must contain unique non-empty strings`);
  }
}

/**
 * Driver-neutral, transaction-safe PostgreSQL coupon ledger.
 * It persists only Tahminsel coupon records and settlement snapshots; it never calls
 * the BSD API or modifies the BSD historical archive.
 */
export function createPostgresCouponLedger(executor: CouponLedgerExecutor): CouponLedgerPersistence {
  return {
    async saveCoupon(input) {
      assertUuid(input.couponId);
      if (!input || !Array.isArray(input.legs) || input.legs.length === 0 ||
          !Number.isFinite(input.stakePerColumn) || input.stakePerColumn <= 0 ||
          !Number.isInteger(input.multiplier ?? 1) || (input.multiplier ?? 1) < 1 ||
          (input.mode !== "single" && input.mode !== "system")) {
        throw new Error("Coupon record identity, stake, multiplier or mode is invalid");
      }
      const legIds = input.legs.map(leg => leg.id);
      assertStringList(legIds, "Coupon leg IDs");
      const bankerIds = input.bankerLegIds ?? [];
      assertStringList(bankerIds, "Banker leg IDs");
      if (bankerIds.some(id => !legIds.includes(id))) throw new Error("Every banker leg must exist in the coupon");
      const systemSizes = input.systemSizes ?? [];
      if (input.mode === "single" && systemSizes.length > 0) throw new Error("Single coupons cannot define system sizes");
      if (input.mode === "system" && (!systemSizes.length ||
          systemSizes.some(size => !Number.isInteger(size) || size < 1 || size > input.legs.length))) {
        throw new Error("System coupon sizes are invalid");
      }
      for (const leg of input.legs) {
        if (!leg.marketId.trim() || !leg.selectionId.trim() ||
            !Number.isFinite(leg.odds) || leg.odds < 1 ||
            !["won", "lost", "void", "pending", "unsupported"].includes(leg.status)) {
          throw new Error("Coupon leg market, selection, odds or status is invalid");
        }
        assertStringList(leg.evidenceIds ?? [], "Leg evidence IDs");
      }

      await executor.transaction(async tx => {
        await tx.query(
          `INSERT INTO tahminsel_coupons
            (coupon_id, mode, stake_per_column, multiplier, system_sizes, banker_leg_ids, status, updated_at)
           VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, 'prepared', NOW())
           ON CONFLICT (coupon_id) DO UPDATE SET
             mode = EXCLUDED.mode,
             stake_per_column = EXCLUDED.stake_per_column,
             multiplier = EXCLUDED.multiplier,
             system_sizes = EXCLUDED.system_sizes,
             banker_leg_ids = EXCLUDED.banker_leg_ids,
             updated_at = NOW()`,
          [input.couponId, input.mode, input.stakePerColumn, input.multiplier ?? 1,
            JSON.stringify(systemSizes), JSON.stringify(bankerIds)]
        );
        const finalized = rowsFrom<{ settlement_id: number | string }>(await tx.query(
          `SELECT settlement_id FROM tahminsel_coupon_settlements
           WHERE coupon_id = $1 AND status = 'settled'
           LIMIT 1`,
          [input.couponId]
        ));
        if (finalized.length > 0) {
          throw new Error("A finalized coupon cannot have its stake, odds or selections edited");
        }
        for (const leg of input.legs) {
          await tx.query(
            `INSERT INTO tahminsel_coupon_legs
              (coupon_id, leg_id, market_id, selection_id, odds, status, evidence_ids, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, NOW())
             ON CONFLICT (coupon_id, leg_id) DO UPDATE SET
               market_id = EXCLUDED.market_id,
               selection_id = EXCLUDED.selection_id,
               odds = EXCLUDED.odds,
               status = EXCLUDED.status,
               evidence_ids = EXCLUDED.evidence_ids,
               updated_at = NOW()`,
            [input.couponId, leg.id, leg.marketId, leg.selectionId, leg.odds,
              leg.status, JSON.stringify(leg.evidenceIds ?? [])]
          );
        }
        await tx.query(
          `DELETE FROM tahminsel_coupon_legs WHERE coupon_id = $1 AND NOT (leg_id = ANY($2::text[]))`,
          [input.couponId, legIds]
        );
      });
    },

    async saveSettlement(input) {
      assertUuid(input.couponId);
      if (!input.settlementRevision.trim() ||
          (input.result.status === "settled" && !input.evidenceIds.length) ||
          input.evidenceIds.some(id => !id.trim()) ||
          new Set(input.evidenceIds).size !== input.evidenceIds.length ||
          !Number.isFinite(Date.parse(input.settledAt))) {
        throw new Error("Settlement revision, evidence IDs and timestamp must be valid");
      }
      const result = input.result;
      const serializedColumns = JSON.stringify(result.columns ?? []);
      const serializedEvidence = JSON.stringify(input.evidenceIds);
      const resultPayload = {
        status: result.status,
        outcome: result.outcome ?? null,
        totalColumns: result.totalColumns ?? null,
        winningColumns: result.winningColumns ?? null,
        losingColumns: result.losingColumns ?? null,
        totalStake: result.totalStake ?? null,
        totalReturn: result.totalReturn ?? null,
        netProfit: result.netProfit ?? null,
        isProfitable: result.isProfitable ?? null,
        columns: JSON.parse(serializedColumns) as unknown,
        evidenceIds: JSON.parse(serializedEvidence) as string[],
        reason: result.reason,
        settledAt: new Date(input.settledAt).toISOString()
      };
      return executor.transaction(async tx => {
        const coupon = rowsFrom<{ coupon_id: string }>(await tx.query(
          "SELECT coupon_id FROM tahminsel_coupons WHERE coupon_id = $1 FOR UPDATE",
          [input.couponId]
        ));
        if (coupon.length !== 1) throw new Error("Coupon must be persisted before its settlement");
        const inserted = await tx.query(
          `INSERT INTO tahminsel_coupon_settlements
            (coupon_id, settlement_revision, status, outcome, total_columns, winning_columns,
             losing_columns, total_stake, total_return, net_profit, is_profitable, columns,
             evidence_ids, reason, settled_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13::jsonb, $14, $15)
           ON CONFLICT (coupon_id, settlement_revision) DO NOTHING
           RETURNING settlement_id`,
          [input.couponId, input.settlementRevision, result.status, result.outcome ?? null,
            result.totalColumns ?? null, result.winningColumns ?? null, result.losingColumns ?? null,
            result.totalStake ?? null, result.totalReturn ?? null, result.netProfit ?? null,
            result.isProfitable ?? null, serializedColumns, serializedEvidence, result.reason,
            resultPayload.settledAt]
        );
        if (rowsFrom<{ settlement_id: number | string }>(inserted).length === 1) {
          await tx.query(
            "UPDATE tahminsel_coupons SET status = $2, updated_at = NOW() WHERE coupon_id = $1",
            [input.couponId, result.status === "settled" ? "settled" : result.status]
          );
          return "inserted";
        }
        const existing = rowsFrom<{ matches: boolean }>(await tx.query(
          `SELECT jsonb_build_object(
             'status', status, 'outcome', outcome, 'totalColumns', total_columns,
             'winningColumns', winning_columns, 'losingColumns', losing_columns,
             'totalStake', total_stake, 'totalReturn', total_return, 'netProfit', net_profit,
             'isProfitable', is_profitable, 'columns', columns, 'evidenceIds', evidence_ids,
             'reason', reason,
             'settledAt', to_char(settled_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
           ) = $3::jsonb AS matches
           FROM tahminsel_coupon_settlements
           WHERE coupon_id = $1 AND settlement_revision = $2`,
          [input.couponId, input.settlementRevision, JSON.stringify(resultPayload)]
        ));
        if (existing.length !== 1) throw new Error("Coupon settlement revision conflict could not be read back");
        if (existing[0]!.matches !== true) {
          throw new Error("A settlement revision cannot be reused with different results or evidence");
        }
        return "already-recorded";
      });
    }
  };
}
