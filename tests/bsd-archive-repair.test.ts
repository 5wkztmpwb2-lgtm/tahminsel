import { describe, expect, it } from "vitest";
import { repairBsdArchiveSections } from "../src/domain/bets/bsd-archive-repair.js";
import { createBsdEventCoverageSnapshot } from "../src/domain/bets/bsd-data-coverage.js";
import type { BsdArchivedEventRecord } from "../src/domain/bets/bsd-archive-record.js";

function archived(): BsdArchivedEventRecord {
  return {
    schemaVersion: 1, sourceId: "bsd", sourceEventId: 42, leagueId: 1, seasonId: 2026,
    recordKey: "bsd:event:42", fetchedAt: "2026-12-04T00:00:00Z", matchStatus: "finished",
    coverage: createBsdEventCoverageSnapshot({ event_id: 42, status: "finished", available: { stats: true, odds: true } }),
    sections: { event: { id: 42 }, stats: { shots: 4 } },
    presentSections: ["event", "stats"],
    sectionFetchStatus: {
      stats: { state: "fetched" },
      odds: { state: "failed", reason: "provider_request_failed" },
      lineups: { state: "unavailable" }
    }
  };
}

describe("BSD archive section repair", () => {
  it("requests only failed sections and preserves already fetched data", async () => {
    const stored = archived();
    const calls: string[] = [];
    let saved: BsdArchivedEventRecord | undefined;
    const result = await repairBsdArchiveSections({
      async get<T>(path: string) {
        calls.push(path);
        return { data: { markets: ["1X2"] } as T, rateLimit: null, rateLimitPolicy: null };
      }
    }, {
      async listEventsWithFailedSections() { return [stored]; },
      async upsertEvent(record) { saved = record; }
    }, { fetchedAt: "2026-12-04T02:00:00Z" });

    expect(calls).toEqual(["/events/42/odds/"]);
    expect(saved?.sections.stats).toEqual({ shots: 4 });
    expect(saved?.sections.odds).toEqual({ markets: ["1X2"] });
    expect(saved?.sectionFetchStatus.odds).toEqual({ state: "fetched" });
    expect(saved?.sectionFetchStatus.lineups).toEqual({ state: "unavailable" });
    expect(result.repairedSections).toBe(1);
    expect(result.stillFailedSections).toBe(0);
  });

  it("keeps failed status after a retry failure and does not write an unchanged record", async () => {
    const stored = archived();
    let writes = 0;
    const result = await repairBsdArchiveSections({
      async get<T>() { throw new Error("temporary failure"); }
    }, {
      async listEventsWithFailedSections() { return [stored]; },
      async upsertEvent() { writes++; }
    });
    expect(writes).toBe(0);
    expect(result.repairedSections).toBe(0);
    expect(result.stillFailedSections).toBe(1);
    expect(result.apiRequests).toBe(1);
  });

  it("propagates HTTP 429 so the scheduled runner can stop", async () => {
    const stored = archived();
    let writes = 0;
    await expect(repairBsdArchiveSections({
      async get<T>() {
        const { BsdApiError } = await import("../src/domain/bets/bsd-api-client.js");
        throw new BsdApiError("rate limited", 429, 60, null);
      }
    }, {
      async listEventsWithFailedSections() { return [stored]; },
      async upsertEvent() { writes++; }
    })).rejects.toThrow("rate limited");
    expect(writes).toBe(0);
  });
});
