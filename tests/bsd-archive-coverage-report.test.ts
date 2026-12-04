import { describe, expect, it } from "vitest";
import { createBsdEventCoverageSnapshot } from "../src/domain/bets/bsd-data-coverage.js";
import { createBsdArchiveCoverageReport } from "../src/domain/bets/bsd-archive-coverage-report.js";

describe("BSD archive coverage report", () => {
  it("aggregates finished matches once and counts coverage by field", () => {
    const first = createBsdEventCoverageSnapshot({
      event_id: 11, status: "finished",
      available: { stats: true, incidents: false },
      stat_keys: ["corners", "goals"], odds_markets: ["match_result"]
    });
    const second = createBsdEventCoverageSnapshot({
      event_id: 12, status: "finished",
      available: { stats: true, incidents: null },
      stat_keys: ["goals"], odds_markets: ["match_result", "over_under"]
    });
    const duplicate = createBsdEventCoverageSnapshot({
      event_id: 11, status: "finished",
      available: { stats: false }, stat_keys: ["shots"]
    });
    const live = createBsdEventCoverageSnapshot({
      event_id: 13, status: "live", available: { stats: true }
    });

    const report = createBsdArchiveCoverageReport(85, 2026, [first, second, duplicate, live]);
    expect(report.finishedMatchCount).toBe(3);
    expect(report.uniqueMatchCount).toBe(2);
    expect(report.duplicateMatchCount).toBe(1);
    expect(report.availabilityTotals.stats).toEqual({ available: 2, unavailable: 0, unknown: 0 });
    expect(report.availabilityTotals.incidents).toEqual({ available: 0, unavailable: 1, unknown: 1 });
    expect(report.statKeyMatchCounts).toEqual({ corners: 1, goals: 2 });
    expect(report.oddsMarketMatchCounts).toEqual({ match_result: 2, over_under: 1 });
  });

  it("returns null average when no known availability exists", () => {
    const snapshot = createBsdEventCoverageSnapshot({ event_id: 1, status: "finished" });
    expect(createBsdArchiveCoverageReport(1, 1, [snapshot]).averageKnownCompleteness).toBeNull();
  });

  it("rejects invalid league or season identifiers", () => {
    expect(() => createBsdArchiveCoverageReport(0, 1, [])).toThrow();
    expect(() => createBsdArchiveCoverageReport(1, 0, [])).toThrow();
  });
});
