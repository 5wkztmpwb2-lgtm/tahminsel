import { describe, expect, it } from "vitest";
import { readBsdArchiveObservationPage } from "../../../src/domain/bets/bsd-archive-observation-reader.js";
import { createBsdArchivedEventRecord } from "../../../src/domain/bets/bsd-archive-record.js";
import { createBsdEventCoverageSnapshot } from "../../../src/domain/bets/bsd-data-coverage.js";
import type { BsdPostgresExecutor } from "../../../src/domain/bets/bsd-postgres-archive-persistence.js";

const archived = createBsdArchivedEventRecord({
  eventId: 7001,
  leagueId: 39,
  seasonId: 2026,
  fetchedAt: "2026-12-05T22:00:00Z",
  event: {
    id: 7001,
    status: "finished",
    event_date: "2026-12-04T18:00:00Z",
    home_team_id: 101,
    away_team_id: 202,
    home_score: 2,
    away_score: 1,
  },
  coverage: createBsdEventCoverageSnapshot({
    event_id: 7001,
    status: "finished",
    available: { stats: true },
  }),
  sections: {
    stats: {
      event_id: 7001,
      first_half: {
        home: { corner_kicks: 2, total_shots: 4, shots_on_target: 1, fouls: 3, yellow_cards: 1, red_cards: 0, offsides: 0 },
        away: { corner_kicks: 1, total_shots: 3, shots_on_target: 1, fouls: 4, yellow_cards: 0, red_cards: 0, offsides: 1 },
      },
      home: { corner_kicks: 6, total_shots: 10, shots_on_target: 4, fouls: 8, yellow_cards: 2, red_cards: 0, offsides: 1 },
      away: { corner_kicks: 3, total_shots: 7, shots_on_target: 2, fouls: 10, yellow_cards: 2, red_cards: 0, offsides: 2 },
    },
  },
  sectionFetchStatus: { stats: { state: "fetched" } },
});

describe("readBsdArchiveObservationPage", () => {
  it("reads persisted finished BSD archive records and projects secondary observations", async () => {
    const calls: Array<{ sql: string; values?: readonly unknown[] }> = [];
    const executor: Pick<BsdPostgresExecutor, "query"> = {
      async query(sql, values) {
        calls.push(values === undefined ? { sql } : { sql, values });
        return { rows: [{ record_key: archived.recordKey, source_id: "bsd", source_event_id: archived.sourceEventId, league_id: 39, season_id: 2026, match_status: "finished", present_sections: archived.presentSections, raw_record: archived }] };
      },
    };

    const page = await readBsdArchiveObservationPage(executor, { leagueId: "39", seasonId: "2026", limit: 50, offset: 0 });

    expect(calls).toHaveLength(1);
    expect(calls[0]?.sql).toContain("source_id = 'bsd'");
    expect(calls[0]?.sql).toContain("match_status = 'finished'");
    expect(calls[0]?.values).toEqual([39, 2026, 50, 0]);
    expect(page.scannedRecords).toBe(1);
    expect(page.mappedRecords).toBe(1);
    expect(page.nextOffset).toBeNull();
    expect(page.observations).toContainEqual(expect.objectContaining({
      subjectId: "101",
      metric: "corners",
      value: 2,
      period: "first_half",
      authority: "secondary",
      sourceId: "bsd-archive",
    }));
  });

  it("does not promote BSD archive observations to official bot evidence", async () => {
    const executor: Pick<BsdPostgresExecutor, "query"> = {
      async query() { return { rows: [{ record_key: archived.recordKey, source_id: "bsd", source_event_id: archived.sourceEventId, league_id: 39, season_id: 2026, match_status: "finished", present_sections: archived.presentSections, raw_record: archived }] }; },
    };
    const page = await readBsdArchiveObservationPage(executor, { leagueId: "39", seasonId: "2026", limit: 10 });
    expect(page.observations.length).toBeGreaterThan(0);
    expect(page.observations.every((item) => item.authority === "secondary")).toBe(true);
  });

  it("rejects rows whose source column contradicts the archive envelope", async () => {
    const executor: Pick<BsdPostgresExecutor, "query"> = {
      async query() {
        return { rows: [{
          record_key: archived.recordKey, source_id: "other",
          source_event_id: archived.sourceEventId, league_id: 39, season_id: 2026,
          match_status: "finished", present_sections: archived.presentSections, raw_record: archived,
        }] };
      },
    };
    const page = await readBsdArchiveObservationPage(executor, { leagueId: "39", seasonId: "2026" });
    expect(page.rejectedRecords).toBe(1);
    expect(page.observations).toEqual([]);
  });

  it("rejects row/envelope section metadata mismatches", async () => {
    const executor: Pick<BsdPostgresExecutor, "query"> = {
      async query() {
        return { rows: [{
          record_key: archived.recordKey, source_id: "bsd",
          source_event_id: archived.sourceEventId, league_id: 39, season_id: 2026,
          match_status: "finished", present_sections: [...archived.presentSections, "odds"], raw_record: archived,
        }] };
      },
    };
    const page = await readBsdArchiveObservationPage(executor, { leagueId: "39", seasonId: "2026" });
    expect(page.rejectedRecords).toBe(1);
    expect(page.observations).toEqual([]);
  });

  it("rejects unsafe paging limits before querying the database", async () => {
    let queried = false;
    const executor: Pick<BsdPostgresExecutor, "query"> = {
      async query() { queried = true; return { rows: [] }; },
    };
    await expect(readBsdArchiveObservationPage(executor, { leagueId: "39", seasonId: "2026", limit: 5001 })).rejects.toThrow();
    expect(queried).toBe(false);
  });
});
