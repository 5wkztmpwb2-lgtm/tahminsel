import { describe, expect, it } from "vitest";
import { readBsdArchiveObservationPage } from "../src/domain/bets/bsd-archive-observation-reader.js";
import { createBsdArchivedEventRecord } from "../src/domain/bets/bsd-archive-record.js";
import { createBsdEventCoverageSnapshot } from "../src/domain/bets/bsd-data-coverage.js";

function archivedRecord(eventId: number) {
  const coverage = createBsdEventCoverageSnapshot({
    event_id: eventId, status: "finished", available: { stats: true }
  });
  return createBsdArchivedEventRecord({
    eventId, leagueId: 4, seasonId: 2026,
    fetchedAt: "2026-12-05T01:00:00Z",
    event: {
      id: eventId, status: "finished", kickoff_at: "2026-11-30T18:00:00Z",
      home_team_id: eventId * 10 + 1, away_team_id: eventId * 10 + 2, home_score: 1, away_score: 0, home_score_ht: 0, away_score_ht: 0
    },
    coverage,
    sections: {
      stats: {
        event_id: eventId,
        stats: {
          first_half: {
            home: { corner_kicks: 3 }, away: { corner_kicks: 2 }
          },
          home: { corner_kicks: 6 }, away: { corner_kicks: 4 }
        }
      }
    },
    sectionFetchStatus: { stats: { state: "fetched" } }
  });
}

describe("read-only BSD archive observation reader", () => {
  it("reads a page of raw archived records and projects paired observations", async () => {
    const record = archivedRecord(77);
    let query = "";
    const result = await readBsdArchiveObservationPage({
      async query(sql) {
        query = sql;
        return { rows: [{ record_key: record.recordKey, source_id: "bsd", source_event_id: record.sourceEventId, league_id: 4, season_id: 2026, match_status: "finished", present_sections: record.presentSections, raw_record: record }] };
      }
    }, { leagueId: "4", seasonId: "2026", limit: 20, offset: 0 });

    expect(query).toContain("FROM bsd_archive_events");
    expect(query).toContain("raw_record");
    expect(query).toContain("league_id = $1");
    expect(result.rejectedRecords).toBe(0);
    expect(result).toMatchObject({
      scannedRecords: 1, mappedRecords: 1, nextOffset: null
    });
    expect(result.observations).toHaveLength(16);
    expect(result.observations.filter(row => row.metric === "team_goals_scored")).toHaveLength(6);
    expect(result.observations.every(row => row.authority === "secondary")).toBe(true);
  });

  it("maps score-only archived events without requiring a stats section", async () => {
    const record = archivedRecord(79);
    delete record.sections.stats;
    record.presentSections = ["event"];
    delete record.sectionFetchStatus.stats;
    const result = await readBsdArchiveObservationPage({
      async query() {
        return { rows: [{ record_key: record.recordKey, source_id: "bsd", source_event_id: record.sourceEventId, league_id: 4, season_id: 2026, match_status: "finished", present_sections: record.presentSections, raw_record: record }] };
      }
    }, { leagueId: "4", seasonId: "2026", limit: 20, offset: 0 });
    expect(result).toMatchObject({ scannedRecords: 1, mappedRecords: 1, rejectedRecords: 0 });
    expect(result.observations).toHaveLength(12);
    expect(result.observations.every(row => row.metric.startsWith("team_goals_"))).toBe(true);
  });

  it("includes older seasons only when explicitly requested", async () => {
    const record = archivedRecord(80);
    record.seasonId = 2025;
    let query = "";
    let values: readonly unknown[] | undefined;
    const result = await readBsdArchiveObservationPage({
      async query(sql, params) {
        query = sql; values = params;
        return { rows: [{ record_key: record.recordKey, source_id: "bsd", source_event_id: record.sourceEventId, league_id: 4, season_id: 2025, match_status: "finished", present_sections: record.presentSections, raw_record: record }] };
      }
    }, { leagueId: "4", seasonId: "2026", limit: 20, offset: 0, includePriorSeasons: true });
    expect(query).toContain("season_id = $2");
    expect(values).toEqual([4, null, 20, 0]);
    expect(result.mappedRecords).toBe(1);
    expect(result.observations.length).toBeGreaterThan(0);
  });

  it("supports bounded paging and rejects unsafe limits", async () => {
    const offsets: unknown[] = [];
    const executor = {
      async query(_sql: string, values?: readonly unknown[]) {
        offsets.push(values?.[3]);
        const record = archivedRecord(78); return { rows: [{ record_key: record.recordKey, source_id: "bsd", source_event_id: record.sourceEventId, league_id: 4, season_id: 2026, match_status: "finished", present_sections: record.presentSections, raw_record: record }] };
      }
    };
    const page = await readBsdArchiveObservationPage(executor, { leagueId: "4", seasonId: "2026", limit: 1, offset: 8 });
    expect(offsets).toEqual([8]);
    expect(page.nextOffset).toBe(9);
    await expect(readBsdArchiveObservationPage(executor, { leagueId: "4", seasonId: "2026", limit: 5001 })).rejects.toThrow();
    await expect(readBsdArchiveObservationPage(executor, { leagueId: "4", seasonId: "" })).rejects.toThrow(/cross-season reads are disabled/);
  });
});
