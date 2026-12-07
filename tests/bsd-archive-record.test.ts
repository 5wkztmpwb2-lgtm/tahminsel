import { describe, expect, it } from "vitest";
import { createBsdArchivedEventRecord } from "../src/domain/bets/bsd-archive-record.js";
import { createBsdEventCoverageSnapshot } from "../src/domain/bets/bsd-data-coverage.js";

describe("BSD archive record", () => {
  const coverage = createBsdEventCoverageSnapshot({
    event_id: 42, status: "finished", available: { stats: true, odds: false }
  });

  it("creates a stable idempotency key and preserves source sections", () => {
    const record = createBsdArchivedEventRecord({
      eventId: 42,
      fetchedAt: "2026-12-04T02:00:00Z",
      event: { id: 42, home_score: 2 },
      coverage,
      sections: { stats: { shots: 8 }, odds: [] }
    });
    expect(record.recordKey).toBe("bsd:event:42");
    expect(record.fetchedAt).toBe("2026-12-04T02:00:00.000Z");
    expect(record.presentSections).toEqual(["event", "odds", "stats"]);
    expect(record.sections.stats).toEqual({ shots: 8 });
    expect(record.sections.odds).toEqual([]);
    expect(record.sectionFetchStatus).toEqual({});
  });

  it("omits null sections rather than storing them as fetched data", () => {
    const record = createBsdArchivedEventRecord({
      eventId: 42, fetchedAt: "2026-12-04T02:00:00Z",
      event: { id: 42 }, coverage, sections: { stats: null, odds: undefined }
    });
    expect(record.presentSections).toEqual(["event"]);
  });

  it("rejects mismatched event identity, invalid dates and non-object event payloads", () => {
    expect(() => createBsdArchivedEventRecord({
      eventId: 43, fetchedAt: "2026-12-04T02:00:00Z", event: { id: 43 }, coverage
    })).toThrow(/coverage/);
    expect(() => createBsdArchivedEventRecord({
      eventId: 42, fetchedAt: "not-a-date", event: { id: 42 }, coverage
    })).toThrow(/fetchedAt/);
    expect(() => createBsdArchivedEventRecord({
      eventId: 42, fetchedAt: "2026-12-04T02:00:00Z", event: [] as unknown as Record<string, unknown>, coverage
    })).toThrow(/event payload/);
  });
});
