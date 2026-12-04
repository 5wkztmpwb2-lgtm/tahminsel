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
  it("executes PostgreSQL-backed repairs inside the exclusive worker lock", async () => {
    const stored = archived();
    let lockCalls = 0;
    let apiCalls = 0;
    const result = await repairBsdArchiveSections({
      async get<T>() {
        apiCalls++;
        return { data: { markets: ["1X2"] } as T, rateLimit: null, rateLimitPolicy: null };
      }
    }, {
      async listEventsWithFailedSections() { return [stored]; },
      async upsertEvent() {},
      async runRepairExclusive<T>(work: (lockedPersistence: {
        listEventsWithFailedSections(limit: number): Promise<BsdArchivedEventRecord[]>;
        upsertEvent(record: BsdArchivedEventRecord): Promise<void>;
      }) => Promise<T>) {
        lockCalls++;
        return work({
          async listEventsWithFailedSections() { return [stored]; },
          async upsertEvent() {}
        });
      }
    });
    expect(lockCalls).toBe(1);
    expect(apiCalls).toBe(1);
    expect(result.repairedSections).toBe(1);
  });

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

  it("propagates HTTP 429 after persisting earlier successful sections for the same event", async () => {
    const stored = archived();
    stored.sectionFetchStatus.lineups = { state: "failed", reason: "provider_request_failed" };
    let writes = 0;
    let saved: BsdArchivedEventRecord | undefined;
    let calls = 0;
    const { BsdApiError } = await import("../src/domain/bets/bsd-api-client.js");
    await expect(repairBsdArchiveSections({
      async get<T>() {
        calls++;
        if (calls === 1) return { data: { markets: ["1X2"] } as T, rateLimit: 'r=2', rateLimitPolicy: null };
        throw new BsdApiError("rate limited", 429, 60, null);
      }
    }, {
      async listEventsWithFailedSections() { return [stored]; },
      async upsertEvent(record) { writes++; saved = record; }
    })).rejects.toThrow("rate limited");
    expect(writes).toBe(1);
    expect(saved?.sectionFetchStatus.odds).toEqual({ state: "fetched" });
    expect(saved?.sectionFetchStatus.lineups?.state).toBe("failed");
  });

  it("stops all later event requests when the provider reports zero remaining quota", async () => {
    const first = archived();
    const second = { ...archived(), sourceEventId: 43, recordKey: "bsd:event:43" };
    const calls: string[] = [];
    const saved: number[] = [];
    const result = await repairBsdArchiveSections({
      async get<T>(path: string) {
        calls.push(path);
        return { data: { markets: ["1X2"] } as T, rateLimit: "r=0", rateLimitPolicy: null };
      }
    }, {
      async listEventsWithFailedSections() { return [first, second]; },
      async upsertEvent(record) { saved.push(record.sourceEventId); }
    });
    expect(calls).toEqual(["/events/42/odds/"]);
    expect(saved).toEqual([42]);
    expect(result.apiRequests).toBe(1);
    expect(result.repairedEventIds).toEqual([42]);
    expect(result.repairedSections).toBe(1);
    expect(result.stillFailedSections).toBe(1);
  });

  it("persists a successful provider payload if quota observation fails", async () => {
    const stored = archived();
    let saved: BsdArchivedEventRecord | undefined;
    let calls = 0;
    await expect(repairBsdArchiveSections({
      async get<T>() {
        calls++;
        return { data: { markets: ["1X2"] } as T, rateLimit: "r=12", rateLimitPolicy: null };
      }
    }, {
      async listEventsWithFailedSections() { return [stored]; },
      async upsertEvent(record) { saved = record; }
    }, {
      quotaGuard: {
        async reserveRequest() {},
        async observeResponse() { throw new Error("quota ledger unavailable"); }
      }
    })).rejects.toThrow("quota ledger unavailable");
    expect(calls).toBe(1);
    expect(saved?.sections.odds).toEqual({ markets: ["1X2"] });
    expect(saved?.sectionFetchStatus.odds).toEqual({ state: "fetched" });
  });

  it("persists prior repairs before propagating a quota reservation refusal", async () => {
    const stored = archived();
    stored.sectionFetchStatus.lineups = { state: "failed", reason: "provider_request_failed" };
    let reservations = 0;
    let saved: BsdArchivedEventRecord | undefined;
    const { BsdApiError } = await import("../src/domain/bets/bsd-api-client.js");
    await expect(repairBsdArchiveSections({
      async get<T>() { return { data: { markets: ["1X2"] } as T, rateLimit: null, rateLimitPolicy: null }; }
    }, {
      async listEventsWithFailedSections() { return [stored]; },
      async upsertEvent(record) { saved = record; }
    }, {
      quotaGuard: {
        async reserveRequest() {
          reservations++;
          if (reservations === 2) throw new BsdApiError("quota exhausted", 429, null, null);
        },
        async observeResponse() {}
      }
    })).rejects.toThrow("quota exhausted");
    expect(saved?.sectionFetchStatus.odds).toEqual({ state: "fetched" });
    expect(saved?.sectionFetchStatus.lineups?.state).toBe("failed");
  });
});
