import { describe, expect, it } from "vitest";
import { mapImportedArchiveToObservations, type ImportedArchiveMatch } from "../../../src/domain/bets/imported-archive-observation-adapter.js";

const baseRecord: ImportedArchiveMatch = {
  sourceId: "community-csv",
  sourceEventId: "event-100",
  sourceEventIdKind: "derived",
  matchId: "match-100",
  playedAt: "2026-04-12T16:00:00Z",
  homeTeamId: "team-home",
  awayTeamId: "team-away",
  fullTimeScore: { home: 3, away: 1 },
  halfTimeScore: { home: 1, away: 0 },
  stats: {
    home: { full_time: { corners: 7, shots: 12 }, first_half: { corners: 3 } },
    away: { full_time: { corners: 4, shots: 5 } },
  },
};

describe("mapImportedArchiveToObservations", () => {
  it("maps scores and team statistics without promoting imported data to official", () => {
    const result = mapImportedArchiveToObservations([baseRecord]);

    expect(result.acceptedRecords).toBe(1);
    expect(result.rejectedRecords).toEqual([]);
    expect(result.observations).toContainEqual(expect.objectContaining({
      subjectId: "team-home",
      metric: "team_goals_scored",
      value: 1,
      period: "first_half",
      authority: "secondary",
      sourceId: "archive:community-csv",
    }));
    expect(result.observations).toContainEqual(expect.objectContaining({
      subjectId: "team-away",
      metric: "corners",
      value: 4,
      period: "full_time",
      authority: "secondary",
    }));
  });

  it("does not allow imported stat fields to duplicate score-derived goal observations", () => {
    const result = mapImportedArchiveToObservations([{
      ...baseRecord,
      stats: {
        home: { full_time: { team_goals_scored: 99 } },
      },
    }]);

    const homeFullTimeGoals = result.observations.filter((item) =>
      item.subjectId === "team-home" &&
      item.metric === "team_goals_scored" &&
      item.period === "full_time",
    );
    expect(homeFullTimeGoals).toHaveLength(1);
    expect(homeFullTimeGoals[0]?.value).toBe(3);
  });

  it("preserves match-total statistics separately from team statistics", () => {
    const result = mapImportedArchiveToObservations([{
      ...baseRecord,
      stats: { match: { full_time: { corners: 11 } } },
    }]);

    expect(result.observations).toContainEqual(expect.objectContaining({
      metric: "corners",
      value: 11,
      subjectId: expect.stringContaining("archive:"),
      period: "full_time",
      authority: "secondary",
    }));
    expect(result.observations.find((item) => item.metric === "corners")?.teamSide).toBeUndefined();
  });

  it("omits absent statistics instead of converting them to zero", () => {
    const result = mapImportedArchiveToObservations([{ ...baseRecord, stats: undefined }].map(({ stats: _stats, ...record }) => record));

    expect(result.observations.some((item) => item.metric === "corners")).toBe(false);
    // A zero derived from a verified score is real evidence, not a fabricated missing statistic.\n    expect(result.observations.some((item) => item.metric === "team_goals_scored" && item.value === 0 && item.period === "first_half")).toBe(true);
  });

  it("keeps provider-issued IDs separate from identical derived row keys", () => {
    const result = mapImportedArchiveToObservations([
      { ...baseRecord, sourceEventId: "same-text-id", sourceEventIdKind: "provider" },
      { ...baseRecord, sourceEventId: "same-text-id", sourceEventIdKind: "derived" },
    ]);
    expect(result.acceptedRecords).toBe(2);
    expect(result.rejectedRecords).toEqual([]);
  });

  it("rejects duplicate source event identities", () => {
    const result = mapImportedArchiveToObservations([baseRecord, { ...baseRecord, matchId: "different-local-id" }]);

    expect(result.acceptedRecords).toBe(1);
    expect(result.rejectedRecords).toContainEqual({
      sourceEventId: "event-100",
      reason: "duplicate_source_event_id",
    });
  });

  it("rejects inconsistent half-time scores", () => {
    const result = mapImportedArchiveToObservations([{
      ...baseRecord,
      halfTimeScore: { home: 4, away: 0 },
    }]);

    expect(result.acceptedRecords).toBe(0);
    expect(result.observations).toEqual([]);
    expect(result.rejectedRecords[0]?.reason).toBe("archive_record_identity_date_or_score_invalid");
  });

  it("rejects invalid stat values without fabricating replacements", () => {
    const result = mapImportedArchiveToObservations([{
      ...baseRecord,
      stats: { home: { full_time: { corners: -1 } } },
    }]);

    expect(result.observations.some((item) => item.metric === "corners")).toBe(false);
    expect(result.rejectedRecords).toContainEqual({
      sourceEventId: "event-100",
      reason: "invalid_stat_value:corners:full_time:home",
    });
  });
});
