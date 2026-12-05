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
      home_team_id: eventId * 10 + 1, away_team_id: eventId * 10 + 2,
      home_score: 2, away_score: 1, home_score_ht: 1, away_score_ht: 0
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

function archivedGoalOnlyRecord(eventId: number) {
  return createBsdArchivedEventRecord({
    eventId, leagueId: 4, seasonId: 2026,
    fetchedAt: "2026-12-05T01:00:00Z",
    event: {
      id: eventId, status: "finished", kickoff_at: "2026-11-30T18:00:00Z",
      home_team_id: eventId * 10 + 1, away_team_id: eventId * 10 + 2,
      home_score: 3, away_score: 2, home_score_ht: 2, away_score_ht: 1
    },
    coverage: createBsdEventCoverageSnapshot({
      event_id: eventId, status: "finished", available: { stats: false }
    }),
    sectionFetchStatus: { stats: { state: "unavailable" } }
  });
}

describe("read-only BSD archive observation reader", () => {
  it("reads a page of raw archived records and projects paired observations", async () => {
    const record = archivedRecord(77);
    let query = "";
    const result = await readBsdArchiveObservationPage({
      async query(sql) {
        query = sql;
        return { rows: [{ raw_record: record }, { raw_record: archivedGoalOnlyRecord(79) }] };
      }
    }, { limit: 20, offset: 0 });

    expect(query).toContain("FROM bsd_archive_events");
    expect(query).toContain("raw_record");
    expect(query).toContain("present_sections @> ARRAY['event']::text[]");
    expect(result).toMatchObject({
      scannedRecords: 2, mappedRecords: 2, nextOffset: null
    });
    expect(result.observations).toHaveLength(28);
    expect(result.observations.some(row => row.matchId === "bsd:event:79" && row.metric === "team_goals_scored")).toBe(true);
    expect(result.observations.every(row => row.authority === "primary_provider")).toBe(true);
  });

  it("supports bounded paging and rejects unsafe limits", async () => {
    const offsets: unknown[] = [];
    const executor = {
      async query(_sql: string, values?: readonly unknown[]) {
        offsets.push(values?.[1]);
        return { rows: [{ raw_record: archivedRecord(78) }] };
      }
    };
    const page = await readBsdArchiveObservationPage(executor, { limit: 1, offset: 8 });
    expect(offsets).toEqual([8]);
    expect(page.nextOffset).toBe(9);
    await expect(readBsdArchiveObservationPage(executor, { limit: 5001 })).rejects.toThrow();
  });
});
