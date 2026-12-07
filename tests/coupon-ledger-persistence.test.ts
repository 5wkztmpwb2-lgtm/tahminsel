import { describe, expect, it } from "vitest";
import {
  createPostgresCouponLedger,
  type CouponLedgerExecutor,
} from "../src/domain/bets/index.js";

const couponId = "c5a9c14f-22b5-4d67-8a9f-2f4d2a7c0e31";

function fakeExecutor() {
  const statements: Array<{ sql: string; values?: readonly unknown[] }> = [];
  let savedPayload: unknown;
  const executor: CouponLedgerExecutor = {
    async query(sql, values) {
      statements.push(values === undefined ? { sql } : { sql, values });
      if (sql.includes("SELECT coupon_id FROM tahminsel_coupons")) return { rows: [{ coupon_id: couponId }] };
      if (sql.includes("INSERT INTO tahminsel_coupon_settlements")) {
        savedPayload = values;
        return { rows: [{ settlement_id: 1 }] };
      }
      return { rows: [] };
    },
    async transaction(work) {
      return work(executor);
    },
  };
  return { executor, statements, getSavedPayload: () => savedPayload };
}

describe("PostgreSQL coupon ledger persistence", () => {
  it("persists coupon header and legs transactionally with evidence references", async () => {
    const fake = fakeExecutor();
    const ledger = createPostgresCouponLedger(fake.executor);
    await ledger.saveCoupon({
      couponId, mode: "system", systemSizes: [2], stakePerColumn: 2, multiplier: 3,
      bankerLegIds: ["a"],
      legs: [
        { id: "a", marketId: "match-result", selectionId: "1", odds: 1.5, status: "pending", evidenceIds: [] },
        { id: "b", marketId: "total-goals-over-under", selectionId: "over-2.5", odds: 2, status: "pending" },
      ],
    });
    expect(fake.statements).toHaveLength(5);
    expect(fake.statements[0]!.sql).toContain("INSERT INTO tahminsel_coupons");
    expect(fake.statements[1]!.sql).toContain("INSERT INTO tahminsel_coupon_legs");
    expect(fake.statements[4]!.sql).toContain("DELETE FROM tahminsel_coupon_legs");
  });

  it("rejects invalid coupon identity and dangling banker IDs before writing", async () => {
    const fake = fakeExecutor();
    const ledger = createPostgresCouponLedger(fake.executor);
    await expect(ledger.saveCoupon({
      couponId: "not-a-uuid", mode: "single", stakePerColumn: 1,
      legs: [{ id: "a", marketId: "m", selectionId: "s", odds: 2, status: "pending" }],
    })).rejects.toThrow("couponId must be a valid UUID");
    await expect(ledger.saveCoupon({
      couponId, mode: "single", stakePerColumn: 1, bankerLegIds: ["missing"],
      legs: [{ id: "a", marketId: "m", selectionId: "s", odds: 2, status: "pending" }],
    })).rejects.toThrow("Every banker leg must exist");
    expect(fake.statements).toHaveLength(0);
  });

  it("records settled totals, columns and source evidence under a stable revision", async () => {
    const fake = fakeExecutor();
    const ledger = createPostgresCouponLedger(fake.executor);
    const saved = await ledger.saveSettlement({
      couponId, settlementRevision: "official-final-v1",
      settledAt: "2026-12-08T20:00:00.000Z", evidenceIds: ["official-score-123"],
      result: {
        status: "settled", outcome: "won", totalColumns: 3, winningColumns: 2,
        losingColumns: 1, totalStake: 3, totalReturn: 8.5, netProfit: 5.5,
        isProfitable: true, columns: [{ legIds: ["a", "b"], outcome: "won", returnAmount: 8.5 }],
        reason: "official_leg_results_and_fixed_odds_coupon_rules_evaluated",
      },
    });
    expect(saved).toBe("inserted");
    expect(fake.statements[1]!.sql).toContain("ON CONFLICT (coupon_id, settlement_revision) DO NOTHING");
    expect(fake.statements[2]!.sql).toContain("UPDATE tahminsel_coupons SET status");
    expect(fake.getSavedPayload()).toBeDefined();
  });

  it("treats an identical settlement revision as idempotent", async () => {
    const executor: CouponLedgerExecutor = {
      async query(sql) {
        if (sql.includes("SELECT coupon_id FROM tahminsel_coupons")) return { rows: [{ coupon_id: couponId }] };
        if (sql.includes("INSERT INTO tahminsel_coupon_settlements")) return { rows: [] };
        if (sql.includes("SELECT jsonb_build_object")) return { rows: [{ matches: true }] };
        return { rows: [] };
      },
      async transaction(work) { return work(executor); },
    };
    const ledger = createPostgresCouponLedger(executor);
    await expect(ledger.saveSettlement({
      couponId, settlementRevision: "stable-revision",
      settledAt: "2026-12-08T20:00:00.000Z", evidenceIds: ["final-score-source"],
      result: {
        status: "settled", outcome: "refunded", totalColumns: 1, winningColumns: 1,
        losingColumns: 0, totalStake: 10, totalReturn: 10, netProfit: 0,
        isProfitable: false, columns: [{ legIds: ["a"], outcome: "won", returnAmount: 10 }],
        reason: "official_leg_results_and_fixed_odds_coupon_rules_evaluated",
      },
    })).resolves.toBe("already-recorded");
  });

  it("allows pending snapshots without pretending they are final", async () => {
    const fake = fakeExecutor();
    const ledger = createPostgresCouponLedger(fake.executor);
    await expect(ledger.saveSettlement({
      couponId, settlementRevision: "awaiting-official-result",
      settledAt: "2026-12-08T20:00:00.000Z", evidenceIds: [],
      result: { status: "pending", reason: "awaiting_official_data" },
    })).resolves.toBe("inserted");
    expect(fake.statements[2]!.values).toEqual([couponId, "pending"]);
  });
});
