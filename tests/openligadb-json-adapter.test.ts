import { describe, expect, it } from "vitest";
import { importOpenLigaDbMatches } from "../src/domain/bets/openligadb-json-adapter.js";

const options = {
  teamIdBySourceTeamId: { "11": "team-bayern", "22": "team-dortmund", "33": "team-ajax" },
  competitionKeyByLeagueShortcut: { bl1: "DE_1", eredivisie: "NL_1" },
  seasonKeyByLeagueAndSeason: { "bl1:2025": "DE_1:2025-26", "eredivisie:2025": "NL_1:2025-26" },
};
const match = {
  matchID: 70001, leagueId: 1, leagueShortcut: "bl1", leagueSeason: 2025,
  matchDateTimeUTC: "2026-02-14T17:30:00Z", matchIsFinished: true,
  team1: { teamId: 11 }, team2: { teamId: 22 },
  // Deliberately reversed: the adapter must select by resultTypeID, not array order.
  matchResults: [
    { resultTypeID: 2, pointsTeam1: 3, pointsTeam2: 1 },
    { resultTypeID: 1, pointsTeam1: 1, pointsTeam2: 1 },
  ],
};

describe("OpenLigaDB match ID adapter", () => {
  it("retains provider ID, competition-season scope and explicit FT/HT result types", () => {
    const result = importOpenLigaDbMatches([match], options);
    expect(result.acceptedRecords).toBe(1);
    expect(result.records[0]).toEqual(expect.objectContaining({
      sourceId: "openligadb@bl1:2025", sourceEventId: "70001", sourceEventIdKind: "provider",
      matchId: "70001", homeTeamId: "team-bayern", awayTeamId: "team-dortmund",
      fullTimeScore: { home: 3, away: 1 }, halfTimeScore: { home: 1, away: 1 },
    }));
    expect(result.sourceIdentities[0]).toEqual(expect.objectContaining({
      provider: "openligadb", providerMatchId: "70001", providerScope: "bl1:2025",
      kickoffPrecision: "exact", kickoffAt: "2026-02-14T17:30:00.000Z",
    }));
    expect(result.observations).toContainEqual(expect.objectContaining({
      metric: "team_goals_scored", subjectId: "team-bayern", value: 3, authority: "secondary",
    }));
  });

  it("does not treat the same numeric ID in another league-season as the same event", () => {
    const other = { ...match, leagueShortcut: "eredivisie", team1: { teamId: 33 }, team2: { teamId: 22 } };
    const result = importOpenLigaDbMatches([match, other], options);
    expect(result.acceptedRecords).toBe(2);
    expect(result.sourceIdentities.map(x => x.providerScope)).toEqual(["bl1:2025", "eredivisie:2025"]);
    expect(result.sourceIdentities[0]?.providerMatchId).toBe(result.sourceIdentities[1]?.providerMatchId);
  });

  it("rejects missing UTC kickoff and unresolved exact source mappings", () => {
    const noTime = importOpenLigaDbMatches([{ ...match, matchDateTimeUTC: null }], options);
    expect(noTime.acceptedRecords).toBe(0);
    expect(noTime.rejectedRows).toContainEqual({ row: 1, reason: "missing_valid_utc_kickoff_timestamp" });
    const unknownTeam = importOpenLigaDbMatches([{ ...match, team1: { teamId: 999 } }], options);
    expect(unknownTeam.rejectedRows).toContainEqual({ row: 1, reason: "unresolved_exact_source_mapping" });
  });

  it("ignores unfinished fixtures and never fabricates a 0-0 result", () => {
    const result = importOpenLigaDbMatches([{ ...match, matchIsFinished: false, matchResults: [] }], options);
    expect(result.acceptedRecords).toBe(0);
    expect(result.rejectedRows).toContainEqual({ row: 1, reason: "invalid_identity_or_match_not_finished" });
  });

  it("rejects finished matches without an explicit full-time result", () => {
    const result = importOpenLigaDbMatches([{ ...match, matchResults: [] }], options);
    expect(result.acceptedRecords).toBe(0);
    expect(result.rejectedRows).toContainEqual({ row: 1, reason: "finished_match_missing_explicit_full_time_result" });
  });

  it("rejects repeated IDs inside the same competition-season scope", () => {
    const result = importOpenLigaDbMatches([match, match], options);
    expect(result.acceptedRecords).toBe(1);
    expect(result.rejectedRows).toContainEqual({ row: 2, reason: "duplicate_match_id_within_league_season" });
  });
});
