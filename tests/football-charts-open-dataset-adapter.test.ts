import { describe, expect, it } from "vitest";
import { importFootballChartsOpenDatasetCsv } from "../src/domain/bets/football-charts-open-dataset-adapter.js";
import { compareExternalMatchIdentities } from "../src/domain/bets/match-identity-registry.js";

const options = {
  datasetRelease: "zenodo:22295583@50c1a7a",
  competitionKeyByLeague: { premier: "ENG_1" },
  seasonKeyByLeagueAndSeason: { "premier::2025-2026": "ENG_1:2025-26" },
  teamIdByLeagueAndExactSourceName: {
    "premier::Liverpool": "team-liverpool",
    "premier::Chelsea": "team-chelsea",
  },
};
const csv = [
  "league,league_name,country,season,match_date,time,home_team,away_team,ht_result,ft_result,home_goals,away_goals,total_goals,result,first_goal_time,all_goal_times",
  "premier,Premier League,England,2025-2026,2026-04-02,19:00,Liverpool,Chelsea,1:0,2:1,2,1,3,H,47,"47,60,80"",
].join("\n");

describe("Football Charts open results and goal timing import", () => {
  it("uses a release-scoped derived key, exact mappings and authoritative HT score", () => {
    const result = importFootballChartsOpenDatasetCsv(csv, options);
    expect(result.acceptedRecords).toBe(1);
    expect(result.records[0]).toEqual(expect.objectContaining({
      sourceId: "football-charts-open-dataset@zenodo:22295583@50c1a7a",
      sourceEventIdKind: "derived",
      homeTeamId: "team-liverpool",
      awayTeamId: "team-chelsea",
      fullTimeScore: { home: 2, away: 1 },
      halfTimeScore: { home: 1, away: 0 },
    }));
    expect(result.sourceIdentities[0]).toEqual(expect.objectContaining({
      provider: "football-charts-open-dataset",
      providerMatchIdKind: "derived",
      providerScope: "release:zenodo:22295583@50c1a7a",
      kickoffPrecision: "minute",
      evidence: expect.objectContaining({ datasetDoi: "10.5281/zenodo.22295583", datasetLicense: "CC-BY-4.0" }),
    }));
    expect(result.goalTimingRecords[0]?.minutes).toEqual([47, 60, 80]);
    expect(result.observations).toContainEqual(expect.objectContaining({
      metric: "team_goals_scored", subjectId: "team-liverpool", period: "first_half", value: 1,
    }));
    expect(result.observations).toContainEqual(expect.objectContaining({
      metric: "team_goals_scored", subjectId: "team-liverpool", period: "second_half", value: 1,
    }));
  });

  it("never cross-links a derived minute-precision row to another provider", () => {
    const source = importFootballChartsOpenDatasetCsv(csv, options).sourceIdentities[0];
    expect(source).toBeDefined();
    if (!source) throw new Error("Expected source identity");
    expect(compareExternalMatchIdentities(source, {
      ...source, provider: "nesine", providerMatchId: "N-1", providerMatchIdKind: "provider",
      providerScope: "bulletin-1", kickoffPrecision: "exact",
    })).toEqual({ decision: "do_not_link", reason: "exact_kickoff_required_date_only_is_unsafe" });
  });

  it("treats absent kickoff time as date-only and keeps the match unmatched", () => {
    const noTime = csv.replace(",19:00,Liverpool", ",,Liverpool");
    const result = importFootballChartsOpenDatasetCsv(noTime, options);
    expect(result.acceptedRecords).toBe(1);
    expect(result.sourceIdentities[0]?.kickoffPrecision).toBe("date_only");
    expect(result.sourceIdentities[0]?.kickoffAt).toBeUndefined();
  });

  it("rejects fuzzy team names and duplicate derived row keys", () => {
    const rows = [
      csv.split("\n")[0],
      "premier,Premier League,England,2025-2026,2026-04-02,19:00,Liverpool FC,Chelsea,1:0,2:1,2,1,3,H,47,"47,60,80"",
      "premier,Premier League,England,2025-2026,2026-04-02,19:00,Liverpool,Chelsea,1:0,2:1,2,1,3,H,47,"47,60,80"",
      "premier,Premier League,England,2025-2026,2026-04-02,19:00,Liverpool,Chelsea,1:0,2:1,2,1,3,H,47,"47,60,80"",
    ].join("\n");
    const result = importFootballChartsOpenDatasetCsv(rows, options);
    expect(result.acceptedRecords).toBe(1);
    expect(result.rejectedRows).toContainEqual({ row: 2, reason: "unresolved_exact_mapping_or_inconsistent_match_result" });
    expect(result.rejectedRows).toContainEqual({ row: 4, reason: "duplicate_derived_row_key_within_release" });
  });

  it("rejects inconsistent scores but keeps valid results when only goal timing is corrupt", () => {
    const badResult = csv.replace("2:1,2,1,3", "3:1,2,1,3");
    expect(importFootballChartsOpenDatasetCsv(badResult, options).acceptedRecords).toBe(0);
    const badTiming = csv.replace('"47,60,80"', '"47,60"');
    const result = importFootballChartsOpenDatasetCsv(badTiming, options);
    expect(result.acceptedRecords).toBe(1);
    expect(result.goalTimingRecords).toEqual([]);
    expect(result.rejectedGoalTimingRows).toContainEqual({ row: 2, reason: "goal_timing_count_or_first_goal_mismatch" });
  });
});
