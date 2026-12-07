import { describe, expect, it } from "vitest";
import { commitBsdArchivePage } from "../src/domain/bets/bsd-archive-store.js";
import { createBsdArchiveCheckpoint } from "../src/domain/bets/bsd-archive-checkpoint.js";
import { createBsdEventCoverageSnapshot } from "../src/domain/bets/bsd-data-coverage.js";

describe("BSD archive page commit", () => {
  const event = (eventId: number) => ({
    eventId,
    fetchedAt: "2026-12-04T02:00:00Z",
    event: { id: eventId, status: "finished" },
    coverage: createBsdEventCoverageSnapshot({
      event_id: eventId, status: "finished", available: { stats: true }
    }),
    sections: { stats: { shots: 5 } }
  });

  it("upserts unique events before persisting the advanced checkpoint", async () => {
    const order: string[] = [];
    const checkpoint = createBsdArchiveCheckpoint({
      leagueId: 1, seasonId: 2026, expectedFinishedCount: 3, pageSize: 2
    });
    const result = await commitBsdArchivePage(checkpoint, {
      offset: 0, reportedCount: 3, events: [event(9), event(8)]
    }, {
      async upsertEvent(record) { order.push(`event:${record.sourceEventId}`); },
      async saveCheckpoint(next) { order.push(`checkpoint:${next.nextOffset}`); }
    });

    expect(order).toEqual(["event:9", "event:8", "checkpoint:2"]);
    expect(result.upsertedEventIds).toEqual([8, 9]);
    expect(result.uniqueEventCount).toBe(2);
    expect(result.checkpoint.nextOffset).toBe(2);
    expect(result.checkpoint.status).toBe("pending");
  });

  it("does not advance or persist checkpoint if an event upsert fails", async () => {
    const checkpoint = createBsdArchiveCheckpoint({
      leagueId: 1, seasonId: 2026, expectedFinishedCount: 2, pageSize: 2
    });
    let checkpointSaved = false;
    await expect(commitBsdArchivePage(checkpoint, {
      offset: 0, reportedCount: 2, events: [event(1), event(2)]
    }, {
      async upsertEvent(record) {
        if (record.sourceEventId === 2) throw new Error("storage unavailable");
      },
      async saveCheckpoint() { checkpointSaved = true; }
    })).rejects.toThrow("storage unavailable");
    expect(checkpoint.nextOffset).toBe(0);
    expect(checkpointSaved).toBe(false);
  });

  it("rejects duplicate event IDs within a page and across resumed pages", async () => {
    const checkpoint = createBsdArchiveCheckpoint({
      leagueId: 1, seasonId: 2026, expectedFinishedCount: 3, pageSize: 2
    });
    let writes = 0;
    const persistence = {
      async upsertEvent() { writes++; },
      async saveCheckpoint() { writes++; }
    };

    await expect(commitBsdArchivePage(checkpoint, {
      offset: 0, reportedCount: 3, events: [event(9), event(9)]
    }, persistence)).rejects.toThrow("duplicate event ID 9");

    const progressed = {
      ...checkpoint,
      nextOffset: 2,
      completedPages: 1,
      processedEventIds: [8, 9]
    };
    await expect(commitBsdArchivePage(progressed, {
      offset: 2, reportedCount: 3, events: [event(9)]
    }, persistence)).rejects.toThrow("previously processed event ID 9");
    expect(writes).toBe(0);
  });

  it("rejects count drift and offset mismatch before writing", async () => {
    const checkpoint = createBsdArchiveCheckpoint({
      leagueId: 1, seasonId: 2026, expectedFinishedCount: 2
    });
    let writes = 0;
    const persistence = {
      async upsertEvent() { writes++; },
      async saveCheckpoint() { writes++; }
    };
    await expect(commitBsdArchivePage(checkpoint, {
      offset: 1, reportedCount: 2, events: [event(1)]
    }, persistence)).rejects.toThrow(/offset/);
    await expect(commitBsdArchivePage(checkpoint, {
      offset: 0, reportedCount: 3, events: [event(1)]
    }, persistence)).rejects.toThrow(/count changed/);
    expect(writes).toBe(0);
  });
});
