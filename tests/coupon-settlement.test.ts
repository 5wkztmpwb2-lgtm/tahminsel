import { describe, expect, it } from "vitest";
import { settleCanonicalMarketSelection, settleCoupon, settleMarketCoupon } from "../src/domain/bets/index.js";

describe("Nesine fixed-odds coupon settlement", () => {
  it("settles an accumulator and calculates return and net profit", () => {
    const result = settleCoupon({
      mode: "single", stakePerColumn: 10,
      legs: [
        { id: "a", odds: 2, status: "won" },
        { id: "b", odds: 1.5, status: "won" },
      ],
    });
    expect(result).toMatchObject({
      status: "settled", outcome: "won", totalColumns: 1,
      totalStake: 10, totalReturn: 30, netProfit: 20, isProfitable: true,
    });
  });

  it("loses an accumulator when any leg loses", () => {
    const result = settleCoupon({
      mode: "single", stakePerColumn: 10,
      legs: [
        { id: "a", odds: 2, status: "won" },
        { id: "b", odds: 1.5, status: "lost" },
      ],
    });
    expect(result).toMatchObject({
      status: "settled", outcome: "lost", totalStake: 10, totalReturn: 0, netProfit: -10,
    });
  });

  it("replaces void selections with odds 1.00 and refunds an all-void column", () => {
    const mixed = settleCoupon({
      mode: "single", stakePerColumn: 10,
      legs: [
        { id: "a", odds: 2, status: "won" },
        { id: "b", odds: 3, status: "void" },
      ],
    });
    const allVoid = settleCoupon({
      mode: "single", stakePerColumn: 10,
      legs: [
        { id: "a", odds: 2, status: "void" },
        { id: "b", odds: 3, status: "void" },
      ],
    });
    expect(mixed).toMatchObject({ outcome: "won", totalReturn: 20, netProfit: 10 });
    expect(allVoid).toMatchObject({ outcome: "refunded", totalReturn: 10, netProfit: 0 });
  });

  it("calculates system return as the sum of every winning column", () => {
    const result = settleCoupon({
      mode: "system", systemSizes: [2], stakePerColumn: 1,
      legs: [
        { id: "a", odds: 1.5, status: "won" },
        { id: "b", odds: 2, status: "won" },
        { id: "c", odds: 2.5, status: "won" },
      ],
    });
    expect(result).toMatchObject({
      status: "settled", outcome: "won", totalColumns: 3, winningColumns: 3,
      totalStake: 3, totalReturn: 11.75, netProfit: 8.75,
    });
  });

  it("can produce a profitable system coupon even when one selection loses", () => {
    const result = settleCoupon({
      mode: "system", systemSizes: [2], stakePerColumn: 1,
      legs: [
        { id: "a", odds: 1.5, status: "lost" },
        { id: "b", odds: 2, status: "won" },
        { id: "c", odds: 2.5, status: "won" },
      ],
    });
    expect(result).toMatchObject({
      status: "settled", outcome: "won", totalColumns: 3, winningColumns: 1,
      totalStake: 3, totalReturn: 5, netProfit: 2, isProfitable: true,
    });
  });

  it("includes banked selections in every system column and loses all columns if a banker loses", () => {
    const result = settleCoupon({
      mode: "system", systemSizes: [2], bankerLegIds: ["banker"], stakePerColumn: 1,
      legs: [
        { id: "banker", odds: 1.4, status: "lost" },
        { id: "a", odds: 2, status: "won" },
        { id: "b", odds: 3, status: "won" },
      ],
    });
    expect(result).toMatchObject({
      status: "settled", outcome: "lost", totalColumns: 2,
      winningColumns: 0, losingColumns: 2, totalStake: 2, totalReturn: 0,
    });
  });

  it("does not finalize a coupon while any leg is pending or unsupported", () => {
    const result = settleCoupon({
      mode: "system", systemSizes: [2], stakePerColumn: 1,
      legs: [
        { id: "a", odds: 1.5, status: "won" },
        { id: "b", odds: 2, status: "pending" },
        { id: "c", odds: 2.5, status: "won" },
      ],
    });
    expect(result).toMatchObject({ status: "pending", reason: "coupon_waits_for_every_leg_to_have_a_final_official_result" });
  });

  it("rejects invalid odds, duplicate legs and impossible system definitions", () => {
    expect(settleCoupon({ mode: "single", stakePerColumn: 1, legs: [{ id: "a", odds: 0.8, status: "won" }] }).status).toBe("invalid");
    expect(settleCoupon({ mode: "single", stakePerColumn: 1, legs: [{ id: "a", odds: 2, status: "won" }, { id: "a", odds: 2, status: "won" }] }).status).toBe("invalid");
    expect(settleCoupon({ mode: "system", systemSizes: [4], stakePerColumn: 1, legs: [{ id: "a", odds: 2, status: "won" }] }).status).toBe("invalid");
  });

  it("applies misli to each column stake before calculating total return", () => {
    const result = settleCoupon({
      mode: "single", stakePerColumn: 2, multiplier: 3,
      legs: [
        { id: "a", odds: 2, status: "won" },
        { id: "b", odds: 1.5, status: "won" },
      ],
    });
    expect(result).toMatchObject({
      status: "settled", totalStake: 6, totalReturn: 18, netProfit: 12,
    });
  });

  it("rejects system coupons whose generated column count exceeds the safety bound", () => {
    const legs = Array.from({ length: 30 }, (_, index) => ({
      id: `leg-${index}`, odds: 1.5, status: "won" as const,
    }));
    expect(settleCoupon({
      mode: "system", systemSizes: [15], stakePerColumn: 1, legs,
    })).toMatchObject({ status: "invalid", reason: "coupon_system_or_banker_configuration_invalid" });
  });

  it("rejects calculations that overflow the safe numeric range", () => {
    const result = settleCoupon({
      mode: "single", stakePerColumn: 1,
      legs: [
        { id: "a", odds: 1e308, status: "won" },
        { id: "b", odds: 1e308, status: "won" },
      ],
    });
    expect(result).toMatchObject({
      status: "invalid", reason: "coupon_calculation_exceeds_safe_numeric_range",
    });
  });

  it("consumes canonical market settlement results directly for coupon settlement", () => {
    const marketResult = settleCanonicalMarketSelection({
      marketId: "match-result",
      selectionId: "1",
      matchId: "coupon-match-1",
      score: { halfTimeHome: 1, halfTimeAway: 0, fullTimeHome: 2, fullTimeAway: 1 },
      scoreEvidence: {
        matchId: "coupon-match-1", sourceId: "official-score", evidenceId: "score-final",
        authority: "official", checkedAt: "2026-12-08T20:00:00Z",
      },
    });
    const result = settleMarketCoupon({
      mode: "single", stakePerColumn: 10,
      legs: [{ id: "match-result-leg", odds: 1.8, settlement: marketResult }],
    });
    expect(marketResult.status).toBe("won");
    expect(result).toMatchObject({ status: "settled", outcome: "won", totalStake: 10, totalReturn: 18, netProfit: 8 });
  });

});