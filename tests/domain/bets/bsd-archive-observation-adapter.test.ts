import { describe, expect, it } from "vitest";
import { mapBsdArchiveRecordToObservations } from "../../../src/domain/bets/bsd-archive-observation-adapter.js";
import type { BsdArchivedEventRecord } from "../../../src/domain/bets/bsd-archive-record.js";

const record: BsdArchivedEventRecord = {
  schemaVersion: 1,
  sourceId: "bsd",
  sourceEventId: 9001,
  leagueId: 10,
  seasonId: 2026,
  recordKey: "bsd:event:9001",
  fetchedAt: "2026-12-05T12:00:00Z",
  matchStatus: "finished",
  coverage: {
    sourceId: "bsd",
    eventId: 9001,
    matchStatus: "finished",
    lineupStatus: null,
    availability: [{ key: "stats", state: "available" }],
    statKeys: [],
    oddsMarkets: [],
    availableCount: 1,
    unavailableCount: 0,
    unknownCount: 0,
    completeness: 1,
  },
  sections: {
    event: {
      id: 9001,
      status: "finished",
      event_date: "2026-12-04T18:00:00Z",
      home_team_id: 101,
      away_team_id: 202,
      home_score: 2,
      away_score: 1,
    },
    stats: {
      event_id: 9001,
      first_half: {
        home: { corner_kicks: 3, total_shots: 5, shots_on_target: 2, fouls: 4, yellow_cards: 1, red_cards: 0, offsides: 1 },
        away: { corner_kicks: 2, total_shots: 4, shots_on_target: 1, fouls: 6, yellow_cards: 2, red_cards: 0, offsides: 0 },
      },
      home: { corner_kicks: 7, total_shots: 12, shots_on_target: 5, fouls: 11, yellow_cards: 2, red_cards: 0, offsides: 2 },
      away: { corner_kicks: 4, total_shots: 8, shots_on_target: 3, fouls: 13, yellow_cards: 3, red_cards: 1, offsides: 1 },
    },
  },
  presentSections: ["event", "stats"],
  sectionFetchStatus: { stats: { state: "fetched" } },
};

describe("mapBsdArchiveRecordToObservations", () => {
  it("maps BSD first-half and full-time team counters from the archived stats root", () => {
    const observations = mapBsdArchiveRecordToObservations(record);

    expect(observations).toContainEqual(expect.objectContaining({
      subjectId: "101",
      teamSide: "home",
      metric: "corners",
      value: 3,
      period: "first_half",
      authority: "secondary",
      sourceId: "bsd-archive",
    }));
    expect(observations).toContainEqual(expect.objectContaining({
      subjectId: "202",
      teamSide: "away",
      metric: "corners",
      value: 4,
      period: "full_time",
      authority: "secondary",
    }));
    expect(observations.length).toBeGreaterThan(0);
  });

  it("does not turn missing or null counters into zero", () => {
    const incomplete: BsdArchivedEventRecord = {
      ...record,
      sections: { ...record.sections, stats: { home: { corner_kicks: null }, away: {} } },
    };
    const observations = mapBsdArchiveRecordToObservations(incomplete);
    expect(observations.some((item) => item.metric === "corners")).toBe(false);
  });

  it("fails closed instead of throwing on malformed archive envelopes", () => {
    const malformedSections = { ...record, sections: undefined };
    const malformedPresence = { ...record, presentSections: undefined };
    expect(mapBsdArchiveRecordToObservations(malformedSections as never)).toEqual([]);
    expect(mapBsdArchiveRecordToObservations(malformedPresence as never)).toEqual([]);
  });

  it("rejects missing final status, score, or mismatched stats identity", () => {
    const missingStatus = {
      ...record,
      sections: { ...record.sections, event: { ...(record.sections.event as Record<string, unknown>), status: undefined } },
    };
    const missingScore = {
      ...record,
      sections: { ...record.sections, event: { ...(record.sections.event as Record<string, unknown>), home_score: undefined } },
    };
    const mismatchedStats = {
      ...record,
      sections: { ...record.sections, stats: { ...(record.sections.stats as Record<string, unknown>), event_id: 9002 } },
    };
    expect(mapBsdArchiveRecordToObservations(missingStatus as never)).toEqual([]);
    expect(mapBsdArchiveRecordToObservations(missingScore as never)).toEqual([]);
    expect(mapBsdArchiveRecordToObservations(mismatchedStats as never)).toEqual([]);
  });

  it("rejects records without stable team IDs", () => {
    const invalid: BsdArchivedEventRecord = {
      ...record,
      sections: { ...record.sections, event: { id: 9001, event_date: "2026-12-04T18:00:00Z" } },
    };
    expect(mapBsdArchiveRecordToObservations(invalid)).toEqual([]);
  });
});
