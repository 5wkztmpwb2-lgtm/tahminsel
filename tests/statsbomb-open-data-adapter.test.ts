import { describe, expect, it } from "vitest";
import { importStatsBombOpenDataMatches } from "../src/domain/bets/statsbomb-open-data-adapter.js";
import { compareExternalMatchIdentities } from "../src/domain/bets/match-identity-registry.js";

const options = {
  datasetCommit: "0123456789abcdef0123456789abcdef01234567",
  competitionKeyBySourceId: { "2": "ENG_1" },
  seasonKeyByCompetitionAndSeason: { "2:27": "ENG_1:2015-16" },
  teamIdBySourceTeamId: { "1": "team-chelsea", "2": "team-liverpool" },
};
const fixture = {
  match_id: 2781, match_date: "2016-02-06", kick_off: "15:00:00.000",
  competition: { competition_id: 2 }, season: { season_id: 27 },
  home_team: { home_team_id: 1 }, away_team: { away_team_id: 2 },
  home_score: 1, away_score: 1,
};
describe("StatsBomb Open Data match identity import", () => {
  it("preserves provider match ID, competition-season scope and pinned commit", () => {
    const result = importStatsBombOpenDataMatches([fixture], options);
    expect(result.acceptedRecords).toBe(1);
    expect(result.records[0]).toEqual(expect.objectContaining({
      sourceId: "statsbomb@2:27", sourceEventId: "2781", sourceEventIdKind: "provider",
      matchId: "2781", homeTeamId: "team-chelsea", awayTeamId: "team-liverpool",
      fullTimeScore: { home: 1, away: 1 },
    }));
    expect(result.sourceIdentities[0]).toEqual(expect.objectContaining({
      provider: "statsbomb", providerMatchId: "2781", providerScope: "2:27",
      sourceVersion: options.datasetCommit, kickoffPrecision: "date_only",
      evidence: { matchDate: "2016-02-06", kickOffLocal: "15:00:00.000" },
    }));
  });
  it("does not infer UTC from a local kick-off time", () => {
    const source = importStatsBombOpenDataMatches([fixture], options).sourceIdentities[0];
    expect(source).toBeDefined();
    if (!source) throw new Error("Expected source identity");
    expect(compareExternalMatchIdentities(source, {
      ...source, provider: "nesine", providerMatchId: "N-2781", providerScope: "bulletin",
      kickoffAt: "2016-02-06T15:00:00Z", kickoffPrecision: "exact",
    })).toEqual({ decision: "do_not_link", reason: "exact_kickoff_required_date_only_is_unsafe" });
  });
  it("rejects missing scores, unresolved IDs and duplicate match IDs", () => {
    const result = importStatsBombOpenDataMatches([
      fixture,
      { ...fixture, match_id: 2782, home_team: { home_team_id: 999 } },
      { ...fixture, match_id: 2783, home_score: null },
      fixture,
    ], options);
    expect(result.acceptedRecords).toBe(1);
    expect(result.rejectedRows).toContainEqual({ row: 2, reason: "unresolved_exact_team_competition_or_season_mapping" });
    expect(result.rejectedRows).toContainEqual({ row: 3, reason: "missing_stable_ids_date_or_completed_score" });
    expect(result.rejectedRows).toContainEqual({ row: 4, reason: "duplicate_match_id_within_competition_season" });
  });
});
