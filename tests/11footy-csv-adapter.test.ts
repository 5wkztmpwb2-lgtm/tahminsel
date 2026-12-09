import { describe, expect, it } from "vitest";
import { importElevenFootyCsv } from "../src/domain/bets/11footy-csv-adapter.js";
import { compareExternalMatchIdentities } from "../src/domain/bets/match-identity-registry.js";

const options = {
  datasetBuildAt: "2026-12-08T22:00:00Z",
  teamIdBySourceTeamId: { "10": "team-liverpool", "20": "team-chelsea" },
  competitionKeyByCode: { PL: "ENG_1" },
  seasonKeyBySourceSeasonId: { "2026": "ENG_1:2026-27" },
  competitionKindByCode: { PL: "league" as const },
};
const matches = [
  "match_id,season_id,competition_code,kickoff_utc,kickoff_precision,local_date,home_team_id,away_team_id,status,home_goals,away_goals,home_goals_half_time,away_goals_half_time",
  "88001,2026,PL,2026-12-10T19:00:00Z,minute,2026-12-10,10,20,played,2,1,1,0",
].join("\n");
const stats = [
  "match_id,team_id,layer,shots,shots_on_target,corners,fouls,offsides,yellow_cards,red_cards,possession_percent",
  "88001,10,report,14,7,6,11,,1,0,",
  "88001,20,report,8,3,4,15,,3,0,",
  "88001,10,feed,15,8,7,12,2,1,0,59",
  "88001,20,feed,9,4,5,16,1,3,0,41",
].join("\n");

describe("11footy VDF 1 CSV import", () => {
  it("preserves the global provider match ID and never uses it as Tahminsel's canonical ID", () => {
    const result = importElevenFootyCsv(matches, stats, options);
    expect(result.acceptedRecords).toBe(1);
    expect(result.sourceIdentities).toContainEqual(expect.objectContaining({
      provider: "11footy", providerMatchId: "88001", providerScope: "global", providerMatchIdKind: "provider",
      sourceVersion: options.datasetBuildAt, providerCompetitionId: "PL", providerSeasonId: "2026",
      providerHomeTeamId: "10", providerAwayTeamId: "20", kickoffPrecision: "minute",
    }));
    expect(result.records[0]).toEqual(expect.objectContaining({
      sourceId: "11footy", sourceEventId: "88001", sourceEventIdKind: "provider", matchId: "88001",
      homeTeamId: "team-liverpool", awayTeamId: "team-chelsea",
      fullTimeScore: { home: 2, away: 1 }, halfTimeScore: { home: 1, away: 0 },
    }));
    expect(result.observations).toContainEqual(expect.objectContaining({
      metric: "shots", subjectId: "team-liverpool", value: 14, authority: "secondary",
    }));
    expect(result.observations).toContainEqual(expect.objectContaining({
      metric: "corners", subjectId: "team-chelsea", value: 4,
    }));
    expect(result.observations).toContainEqual(expect.objectContaining({
      metric: "offsides", subjectId: "team-liverpool", value: 2,
    }));
  });

  it("does not treat the documented minute kickoff precision as exact cross-source proof", () => {
    const result = importElevenFootyCsv(matches, stats, options);
    const source = result.sourceIdentities[0];
    expect(source).toBeDefined();
    if (!source) throw new Error("Expected source identity");
    expect(compareExternalMatchIdentities(source, {
      ...source, provider: "nesine", providerMatchId: "N-991", providerScope: "bulletin-2026-12-10",
      kickoffPrecision: "exact",
    })).toEqual({ decision: "do_not_link", reason: "exact_kickoff_required_date_only_is_unsafe" });
  });

  it("does not retain minute precision when the source timestamp is missing", () => {
    const rows = [
      matches.split("\n")[0],
      "88004,2026,PL,,minute,2026-12-10,10,20,played,1,0,1,0",
    ].join("\n");
    const result = importElevenFootyCsv(rows, undefined, options);
    expect(result.sourceIdentities[0]?.kickoffPrecision).toBe("unknown");
  });

  it("rejects scheduled matches, unresolved source team IDs and duplicate global match IDs", () => {
    const rows = [
      matches.split("\n")[0],
      matches.split("\n")[1],
      "88002,2026,PL,2026-12-11T19:00:00Z,minute,2026-12-11,10,20,scheduled,,,",
      "88003,2026,PL,2026-12-12T19:00:00Z,minute,2026-12-12,999,20,played,1,0,1,0",
      "88001,2026,PL,2026-12-10T19:00:00Z,minute,2026-12-10,10,20,played,2,1,1,0",
    ].join("\n");
    const result = importElevenFootyCsv(rows, undefined, options);
    expect(result.acceptedRecords).toBe(1);
    expect(result.rejectedRows).toContainEqual({ row: 3, reason: "unresolved_identity_or_not_a_played_result" });
    expect(result.rejectedRows).toContainEqual({ row: 4, reason: "unresolved_identity_or_not_a_played_result" });
    expect(result.rejectedRows).toContainEqual({ row: 5, reason: "duplicate_11footy_global_match_id" });
  });

  it("does not guess a statistics layer when competition type is unknown", () => {
    const { competitionKindByCode: _ignored, ...unknownKindOptions } = options;
    const result = importElevenFootyCsv(matches, stats, unknownKindOptions);
    expect(result.acceptedRecords).toBe(1);
    expect(result.observations.some(x => ["shots", "corners", "yellow_cards"].includes(x.metric))).toBe(false);
  });

  it("uses feed stats for cups and omits uncounted zero corners/fouls but keeps cards", () => {
    const cupOptions = { ...options, competitionKindByCode: { PL: "cup" as const } };
    const cupStats = [
      "match_id,team_id,layer,shots,corners,fouls,yellow_cards",
      "88001,10,feed,12,0,0,1",
      "88001,20,feed,9,0,0,2",
    ].join("\n");
    const result = importElevenFootyCsv(matches, cupStats, cupOptions);
    expect(result.observations.some(x => x.metric === "corners")).toBe(false);
    expect(result.observations.some(x => x.metric === "fouls")).toBe(false);
    expect(result.observations).toContainEqual(expect.objectContaining({
      metric: "yellow_cards", subjectId: "team-liverpool", value: 1,
    }));
  });

  it("rejects malformed and duplicated statistics rows instead of silently choosing one", () => {
    const duplicateStats = [
      "match_id,team_id,layer,shots",
      "88001,10,report,12",
      "88001,10,report,13",
      "88001,10,report,14",
      "88001,20,report,8",
    ].join("\n");
    const result = importElevenFootyCsv(matches, duplicateStats, options);
    expect(result.rejectedStatsRows).toContainEqual({ row: 3, reason: "duplicate_match_team_layer_stats" });
    expect(result.rejectedStatsRows).toContainEqual({ row: 4, reason: "duplicate_match_team_layer_stats" });
    expect(result.observations.some(x => x.metric === "shots" && x.subjectId === "team-liverpool")).toBe(false);
  });
});
