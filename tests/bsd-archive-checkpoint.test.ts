import { describe, expect, it } from "vitest";
import { advanceBsdArchiveCheckpoint, createBsdArchiveCheckpoint } from "../src/domain/bets/bsd-archive-checkpoint.js";

describe("BSD archive checkpoint", () => {
  it("advances only after a page is committed and marks the season complete", () => {
    const first = createBsdArchiveCheckpoint({ leagueId: 12, seasonId: 2026, expectedFinishedCount: 3, pageSize: 2 });
    const second = advanceBsdArchiveCheckpoint(first, { offset: 0, eventIds: [9, 8], reportedCount: 3 });
    expect(second.nextOffset).toBe(2);
    expect(second.status).toBe("pending");
    const final = advanceBsdArchiveCheckpoint(second, { offset: 2, eventIds: [7], reportedCount: 3 });
    expect(final.nextOffset).toBe(3);
    expect(final.processedEventIds).toEqual([7, 8, 9]);
    expect(final.status).toBe("complete");
  });

  it("creates an already-complete checkpoint for an empty season", () => {
    expect(createBsdArchiveCheckpoint({ leagueId: 1, seasonId: 1, expectedFinishedCount: 0 }).status).toBe("complete");
  });

  it("rejects offset gaps, count drift, premature empty pages and invalid event IDs", () => {
    const cp = createBsdArchiveCheckpoint({ leagueId: 1, seasonId: 2, expectedFinishedCount: 3, pageSize: 2 });
    expect(() => advanceBsdArchiveCheckpoint(cp, { offset: 1, eventIds: [1], reportedCount: 3 })).toThrow();
    expect(() => advanceBsdArchiveCheckpoint(cp, { offset: 0, eventIds: [1], reportedCount: 4 })).toThrow();
    expect(() => advanceBsdArchiveCheckpoint(cp, { offset: 0, eventIds: [], reportedCount: 3 })).toThrow();
    expect(() => advanceBsdArchiveCheckpoint(cp, { offset: 0, eventIds: [0], reportedCount: 3 })).toThrow();
  });

  it("rejects duplicate IDs within a page and IDs already present in the checkpoint", () => {
    const cp = createBsdArchiveCheckpoint({ leagueId: 1, seasonId: 2, expectedFinishedCount: 4, pageSize: 2 });
    const first = advanceBsdArchiveCheckpoint(cp, { offset: 0, eventIds: [8, 9], reportedCount: 4 });
    expect(() => advanceBsdArchiveCheckpoint(first, { offset: 2, eventIds: [9, 10], reportedCount: 4 }))
      .toThrow("repeats previously processed event ID");
    expect(() => advanceBsdArchiveCheckpoint(first, { offset: 2, eventIds: [10, 10], reportedCount: 4 }))
      .toThrow("duplicate event ID");
  });

  it("rejects changes after completion", () => {
    const cp = createBsdArchiveCheckpoint({ leagueId: 1, seasonId: 2, expectedFinishedCount: 1 });
    const done = advanceBsdArchiveCheckpoint(cp, { offset: 0, eventIds: [42], reportedCount: 1 });
    expect(() => advanceBsdArchiveCheckpoint(done, { offset: 1, eventIds: [], reportedCount: 1 })).toThrow();
  });
});
