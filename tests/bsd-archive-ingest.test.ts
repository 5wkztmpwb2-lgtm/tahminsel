import { describe, expect, it } from "vitest";
import { ingestBsdArchivePage } from "../src/domain/bets/bsd-archive-ingest.js";
import { createBsdArchiveCheckpoint } from "../src/domain/bets/bsd-archive-checkpoint.js";
import { BsdApiError } from "../src/domain/bets/bsd-api-client.js";

describe("BSD archive ingestion", () => {
  it("fetches only available sections and commits events before the checkpoint", async () => {
    const requests: string[] = [];
    const writes: string[] = [];
    const api = {
      async get<T>(path: string) {
        requests.push(path);
        const values: Record<string, unknown> = {
          "/events/?league_id=4&season_id=2026&status=finished&limit=1&offset=0": {
            count: 1, results: [{ id: 77, status: "finished" }]
          },
          "/events/77/": { id: 77, status: "finished", has_play_by_play: true },
          "/events/77/availability/": {
            event_id: 77, status: "finished",
            available: { stats: true, lineups: false, incidents: true, shotmap: true,
              player_stats: true, odds: true, heatmaps: false },
            stat_keys: ["corner_kicks"], odds_markets: ["1x2"]
          },
          "/events/77/stats/": { home: { total_shots: 4 }, shotmap: [{ id: "s1" }] },
          "/events/77/incidents/": { incidents: [{ id: "i1" }] },
          "/events/77/commentary/": { commentary: [{ id: "c1" }] },
          "/events/77/player-stats/": { players: [{ player_id: 9 }] },
          "/events/77/odds/": { markets: [{ market: "1x2" }] }
        };
        if (!(path in values)) throw new Error(`Unexpected request: ${path}`);
        return { data: values[path] as T, rateLimit: null, rateLimitPolicy: null };
      }
    };
    const checkpoint = createBsdArchiveCheckpoint({
      leagueId: 4, seasonId: 2026, expectedFinishedCount: 1, pageSize: 2
    });
    const result = await ingestBsdArchivePage(checkpoint, api, {
      async upsertEvent(record) {
        writes.push(`event:${record.sourceEventId}`);
        expect(record.leagueId).toBe(4);
        expect(record.seasonId).toBe(2026);
        expect(record.presentSections).toContain("shotmap");
        expect(record.presentSections).toContain("playerStats");
        expect(record.presentSections).not.toContain("lineups");
        expect(record.sections.shotmap).toEqual([{ id: "s1" }]);
      },
      async saveCheckpoint(next) { writes.push(`checkpoint:${next.nextOffset}`); }
    }, { maxEvents: 1, maxApiRequests: 10, fetchedAt: "2026-12-04T02:00:00Z" });

    expect(result.eventCount).toBe(1);
    expect(result.apiRequests).toBe(8);
    expect(result.checkpoint.status).toBe("complete");
    expect(writes).toEqual(["event:77", "checkpoint:1"]);
    expect(requests).not.toContain("/events/77/lineups/");
    expect(requests).not.toContain("/events/77/heatmaps/");
  });

  it("commits available sections and records a failed optional section for later repair", async () => {
    const checkpoint = createBsdArchiveCheckpoint({
      leagueId: 4, seasonId: 2026, expectedFinishedCount: 1, pageSize: 1
    });
    let savedRecord: import("../src/domain/bets/bsd-archive-record.js").BsdArchivedEventRecord | undefined;
    const api = {
      async get<T>(path: string) {
        const values: Record<string, unknown> = {
          "/events/?league_id=4&season_id=2026&status=finished&limit=1&offset=0": { count: 1, results: [{ id: 88 }] },
          "/events/88/": { id: 88, status: "finished" },
          "/events/88/availability/": {
            event_id: 88, status: "finished",
            available: { stats: true, incidents: true, odds: true, lineups: false, shotmap: false, player_stats: false, heatmaps: false }
          },
          "/events/88/stats/": { home: { shots: 7 } },
          "/events/88/incidents/": { incidents: [] }
        };
        if (path === "/events/88/odds/") throw new Error("temporary upstream outage");
        if (!(path in values)) throw new Error(`Unexpected request: ${path}`);
        return { data: values[path] as T, rateLimit: null, rateLimitPolicy: null };
      }
    };
    const result = await ingestBsdArchivePage(checkpoint, api, {
      async upsertEvent(record) { savedRecord = record; },
      async saveCheckpoint() {}
    }, { maxEvents: 1, maxApiRequests: 10 });
    expect(result.checkpoint.status).toBe("complete");
    expect(savedRecord?.sections.stats).toEqual({ home: { shots: 7 } });
    expect(savedRecord?.sections.incidents).toEqual({ incidents: [] });
    expect(savedRecord?.sectionFetchStatus.odds).toEqual({ state: "failed", reason: "provider_request_failed" });
    expect(savedRecord?.sectionFetchStatus.lineups).toEqual({ state: "unavailable" });
    expect(savedRecord?.sectionFetchStatus.heatmaps).toEqual({ state: "unavailable" });
  });

  it("does not swallow HTTP 429 while fetching an optional section", async () => {
    const checkpoint = createBsdArchiveCheckpoint({
      leagueId: 4, seasonId: 2026, expectedFinishedCount: 1, pageSize: 1
    });
    let writes = 0;
    const api = {
      async get<T>(path: string) {
        if (path === "/events/89/odds/") throw new BsdApiError("rate limited", 429, 60, null);
        const values: Record<string, unknown> = {
          "/events/?league_id=4&season_id=2026&status=finished&limit=1&offset=0": { count: 1, results: [{ id: 89 }] },
          "/events/89/": { id: 89, status: "finished" },
          "/events/89/availability/": { event_id: 89, status: "finished", available: { odds: true } }
        };
        if (!(path in values)) throw new Error(`Unexpected request: ${path}`);
        return { data: values[path] as T, rateLimit: null, rateLimitPolicy: null };
      }
    };
    await expect(ingestBsdArchivePage(checkpoint, api, {
      async upsertEvent() { writes++; }, async saveCheckpoint() { writes++; }
    }, { maxEvents: 1, maxApiRequests: 10 })).rejects.toThrow("rate limited");
    expect(writes).toBe(0);
    expect(checkpoint.nextOffset).toBe(0);
  });

  it("does not persist a page when an available section cannot be fetched", async () =>
    const checkpoint = createBsdArchiveCheckpoint({
      leagueId: 4, seasonId: 2026, expectedFinishedCount: 1, pageSize: 1
    });
    let writes = 0;
    const api = {
      async get<T>(path: string) {
        const values: Record<string, unknown> = {
          "/events/?league_id=4&season_id=2026&status=finished&limit=1&offset=0": {
            count: 1, results: [{ id: 77 }]
          },
          "/events/77/": { id: 77, status: "finished" },
          "/events/77/availability/": {
            event_id: 77, status: "finished", available: { stats: true }
          }
        };
        if (!(path in values)) throw new Error("upstream section failed");
        return { data: values[path] as T, rateLimit: null, rateLimitPolicy: null };
      }
    };
    await expect(ingestBsdArchivePage(checkpoint, api, {
      async upsertEvent() { writes++; },
      async saveCheckpoint() { writes++; }
    }, { maxEvents: 1, maxApiRequests: 10 })).rejects.toThrow("upstream section failed");
    expect(writes).toBe(0);
    expect(checkpoint.nextOffset).toBe(0);
  });

  it("uses the full worst-case per-event budget without issuing an extra request", async () => {
    const requests: string[] = [];
    const checkpoint = createBsdArchiveCheckpoint({
      leagueId: 4, seasonId: 2026, expectedFinishedCount: 1, pageSize: 1
    });
    const values: Record<string, unknown> = {
      "/events/?league_id=4&season_id=2026&status=finished&limit=1&offset=0": {
        count: 1, results: [{ id: 78 }]
      },
      "/events/78/": { id: 78, status: "finished", has_play_by_play: true },
      "/events/78/availability/": {
        event_id: 78, status: "finished",
        available: { stats: true, lineups: true, incidents: true, shotmap: true,
          player_stats: true, odds: true, heatmaps: true }
      },
      "/events/78/stats/": { home: { total_shots: 5 }, shotmap: [{ id: "shot-1" }] },
      "/events/78/lineups/": { lineups: [] },
      "/events/78/incidents/": { incidents: [] },
      "/events/78/commentary/": { commentary: [] },
      "/events/78/player-stats/": { players: [] },
      "/events/78/odds/": { markets: [] },
      "/events/78/heatmaps/": { heatmaps: [] }
    };
    const api = {
      async get<T>(path: string) {
        requests.push(path);
        if (!(path in values)) throw new Error("Unexpected request");
        return { data: values[path] as T, rateLimit: null, rateLimitPolicy: null };
      }
    };
    const writes: string[] = [];
    const result = await ingestBsdArchivePage(checkpoint, api, {
      async upsertEvent(record) { writes.push(`event:${record.sourceEventId}`); },
      async saveCheckpoint(next) { writes.push(`checkpoint:${next.nextOffset}`); }
    }, { maxEvents: 1, maxApiRequests: 10 });

    expect(result.apiRequests).toBe(10);
    expect(requests).toHaveLength(10);
    expect(writes).toEqual(["event:78", "checkpoint:1"]);
  });


  it("stops before the next request when BSD reports zero daily quota", async () => {
    const checkpoint = createBsdArchiveCheckpoint({
      leagueId: 4, seasonId: 2026, expectedFinishedCount: 1, pageSize: 1
    });
    const requests: string[] = [];
    let writes = 0;
    const api = {
      async get<T>(path: string) {
        requests.push(path);
        return {
          data: { count: 1, results: [{ id: 79 }] } as T,
          rateLimit: '"football";r=0;t=600',
          rateLimitPolicy: '"football";q=7500;w=86400'
        };
      }
    };
    await expect(ingestBsdArchivePage(checkpoint, api, {
      async upsertEvent() { writes++; },
      async saveCheckpoint() { writes++; }
    }, { maxEvents: 1, maxApiRequests: 10 })).rejects.toThrow(/daily API quota exhausted/);
    expect(requests).toHaveLength(1);
    expect(writes).toBe(0);
    expect(checkpoint.nextOffset).toBe(0);
  });

});
