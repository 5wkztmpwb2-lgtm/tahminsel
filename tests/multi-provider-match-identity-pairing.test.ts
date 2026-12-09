import { describe, expect, it } from "vitest";
import { importFootballDataOrgMatches } from "../src/domain/bets/football-data-org-json-adapter.js";
import { importOpenLigaDbMatches } from "../src/domain/bets/openligadb-json-adapter.js";
import { importStatsBombOpenDataMatches } from "../src/domain/bets/statsbomb-open-data-adapter.js";
import { pairExternalArchiveRecords } from "../src/domain/bets/external-archive-persistence.js";

describe("multi-provider archive identity pairing", () => {
  it("pairs football-data.org provider ID only with its exact competition-season namespace", () => {
    const imported = importFootballDataOrgMatches({ matches: [{
      id: 81, utcDate: "2026-10-01T18:00:00Z", status: "FINISHED",
      competition: { id: 2002 }, season: { id: 228 }, homeTeam: { id: 5 }, awayTeam: { id: 4 },
      score: { fullTime: { home: 1, away: 0 } },
    }] }, {
      competitionKeyBySourceId: { "2002": "DE_1" },
      seasonKeyByCompetitionAndSeason: { "2002:228": "DE_1:2026-27" },
      teamIdBySourceTeamId: { "5": "bayern", "4": "dortmund" },
    });
    const paired = pairExternalArchiveRecords(imported.records, imported.sourceIdentities);
    expect(paired.items).toHaveLength(1);
    expect(paired.items[0]?.identity.providerMatchId).toBe("81");
    const wrongScope = pairExternalArchiveRecords(imported.records, [
      { ...imported.sourceIdentities[0]!, providerScope: "2002:229" },
    ]);
    expect(wrongScope.items).toHaveLength(0);
  });

  it("keeps OpenLigaDB same-number IDs separate by league-season", () => {
    const imported = importOpenLigaDbMatches([
      { matchID: 99, leagueId: 1, leagueShortcut: "bl1", leagueSeason: 2026,
        matchDateTimeUTC: "2026-10-01T18:00:00Z", matchIsFinished: true,
        team1: { teamId: 1 }, team2: { teamId: 2 },
        matchResults: [{ resultTypeID: 2, pointsTeam1: 2, pointsTeam2: 0 }] },
    ], {
      teamIdBySourceTeamId: { "1": "bayern", "2": "dortmund" },
      competitionKeyByLeagueShortcut: { bl1: "DE_1" },
      seasonKeyByLeagueAndSeason: { "bl1:2026": "DE_1:2026-27" },
    });
    expect(pairExternalArchiveRecords(imported.records, imported.sourceIdentities).items).toHaveLength(1);
  });

  it("pairs StatsBomb archive rows internally but never auto-links its date-only identity across providers", () => {
    const imported = importStatsBombOpenDataMatches([{
      match_id: 1234, match_date: "2026-10-01", kick_off: "18:00:00.000",
      competition: { competition_id: 2 }, season: { season_id: 27 },
      home_team: { home_team_id: 1 }, away_team: { away_team_id: 2 },
      home_score: 2, away_score: 1,
    }], {
      datasetCommit: "abcdef0123456789abcdef0123456789abcdef01",
      competitionKeyBySourceId: { "2": "ENG_1" },
      seasonKeyByCompetitionAndSeason: { "2:27": "ENG_1:2026-27" },
      teamIdBySourceTeamId: { "1": "chelsea", "2": "liverpool" },
    });
    expect(pairExternalArchiveRecords(imported.records, imported.sourceIdentities).items).toHaveLength(1);
    expect(imported.sourceIdentities[0]?.kickoffPrecision).toBe("date_only");
  });
});
