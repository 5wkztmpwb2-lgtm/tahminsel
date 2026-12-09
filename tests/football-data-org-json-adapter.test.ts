import { describe, expect, it } from "vitest";
import { importFootballDataOrgMatches } from "../src/domain/bets/football-data-org-json-adapter.js";
import { compareExternalMatchIdentities } from "../src/domain/bets/match-identity-registry.js";
const options = {
  competitionKeyBySourceId: { "2002": "DE_1" },
  seasonKeyByCompetitionAndSeason: { "2002:228": "DE_1:2025-26" },
  teamIdBySourceTeamId: { "5": "team-bayern", "4": "team-dortmund" },
};
const fixture = {
  id: 60001, utcDate: "2026-02-14T17:30:00Z", status: "FINISHED",
  competition: { id: 2002 }, season: { id: 228 },
  homeTeam: { id: 5 }, awayTeam: { id: 4 },
  score: { fullTime: { home: 3, away: 1 }, halfTime: { home: 1, away: 0 } },
};
describe("football-data.org v4 match identity import", () => {
  it("preserves provider ID, competition-season scope and UTC kickoff", () => {
    const result = importFootballDataOrgMatches({ matches: [fixture] }, options);
    expect(result.acceptedRecords).toBe(1);
    expect(result.records[0]).toEqual(expect.objectContaining({
      sourceId: "football-data.org@2002:228", sourceEventId: "60001", sourceEventIdKind: "provider",
      homeTeamId: "team-bayern", awayTeamId: "team-dortmund",
      fullTimeScore: { home: 3, away: 1 }, halfTimeScore: { home: 1, away: 0 },
    }));
    expect(result.sourceIdentities[0]).toEqual(expect.objectContaining({
      provider: "football-data.org", providerMatchId: "60001", providerScope: "2002:228",
      kickoffAt: "2026-02-14T17:30:00.000Z", kickoffPrecision: "exact",
    }));
  });
  it("creates only a review candidate for an exact cross-source fingerprint", () => {
    const source = importFootballDataOrgMatches({ matches: [fixture] }, options).sourceIdentities[0];
    expect(source).toBeDefined();
    if (!source) throw new Error("Expected identity");
    expect(compareExternalMatchIdentities(source, {
      ...source, provider: "nesine", providerMatchId: "N-60001", providerScope: "event-list",
    })).toEqual({ decision: "review_candidate", reason: "cross_source_fingerprint_matches",
      fields: ["competitionKey", "seasonKey", "homeTeamId", "awayTeamId", "kickoffAt"] });
  });
  it("rejects unfinished games, missing scores and unresolved team mappings", () => {
    const result = importFootballDataOrgMatches({ matches: [
      fixture, { ...fixture, id: 60002, status: "SCHEDULED" },
      { ...fixture, id: 60003, score: { fullTime: null } },
      { ...fixture, id: 60004, homeTeam: { id: 999 } },
    ] }, options);
    expect(result.acceptedRecords).toBe(1);
    expect(result.rejectedRows).toContainEqual({ row: 2, reason: "missing_identity_utc_finished_status_or_full_time_score" });
    expect(result.rejectedRows).toContainEqual({ row: 3, reason: "missing_identity_utc_finished_status_or_full_time_score" });
    expect(result.rejectedRows).toContainEqual({ row: 4, reason: "unresolved_exact_team_competition_or_season_mapping" });
  });
});
