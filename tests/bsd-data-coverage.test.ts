import { describe, expect, it } from "vitest";
import { createBsdEventCoverageSnapshot } from "../src/domain/bets/bsd-data-coverage.js";

describe("BSD event data coverage snapshot", () => {
  it("preserves available, unavailable and unknown states separately", () => {
    const snapshot = createBsdEventCoverageSnapshot({
      event_id: 90210,
      status: "finished",
      lineup_status: "available",
      available: { stats: true, incidents: false, odds: null },
      stat_keys: ["corners", "goals", "corners"],
      odds_markets: ["match_result"]
    });

    expect(snapshot.sourceId).toBe("bsd");
    expect(snapshot.eventId).toBe(90210);
    expect(snapshot.availableCount).toBe(1);
    expect(snapshot.unavailableCount).toBe(1);
    expect(snapshot.unknownCount).toBe(1);
    expect(snapshot.completeness).toBe(0.5);
    expect(snapshot.statKeys).toEqual(["corners", "goals"]);
    expect(snapshot.oddsMarkets).toEqual(["match_result"]);
  });

  it("does not invent a completeness percentage when no flags exist", () => {
    const snapshot = createBsdEventCoverageSnapshot({ event_id: 1 });
    expect(snapshot.completeness).toBeNull();
    expect(snapshot.unknownCount).toBe(0);
  });

  it("rejects invalid event identifiers", () => {
    expect(() => createBsdEventCoverageSnapshot({ event_id: 0 })).toThrow();
    expect(() => createBsdEventCoverageSnapshot({ event_id: 1.2 })).toThrow();
  });
});
