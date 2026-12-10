import { describe, expect, it } from "vitest";
import {
  buildTeamHistoryNameFilter,
  mergeTeamHistoryRows,
  normalizeTeamHistoryKey,
  teamHistoryNameCandidates,
} from "../supabase/functions/tahminsel-match-analysis/domain/engines/team-history-query.js";

describe("team history identity fallback", () => {
  it("normalizes known short fixture names to the archive identity", () => {
    expect(normalizeTeamHistoryKey("B. Leverkusen")).toBe("bayer04leverkusen");
    expect(normalizeTeamHistoryKey("Bayer 04 Leverkusen")).toBe("bayer04leverkusen");
    expect(normalizeTeamHistoryKey("Beşiktaş")).toBe("besiktasjk");
    expect(normalizeTeamHistoryKey("Beşiktaş JK")).toBe("besiktasjk");
    expect(normalizeTeamHistoryKey("Ajax")).toBe("afcajax");
    expect(normalizeTeamHistoryKey("AGF Aarhus")).toBe("agf");
    expect(normalizeTeamHistoryKey("U. S. Gilloise")).toBe("royaleunionsaintgilloise");
    expect(normalizeTeamHistoryKey("Nordsjælland")).toBe("fcnordsjaelland");
    expect(normalizeTeamHistoryKey("Lyon")).toBe("olympiquelyonnais");
    expect(normalizeTeamHistoryKey("Marsilya")).toBe("olympiquedemarseille");
  });

  it("queries only exact known archive labels for both teams", () => {
    const filter = buildTeamHistoryNameFilter("B. Leverkusen", "Beşiktaş");
    expect(filter).toContain('home_team.eq."Bayer 04 Leverkusen"');
    expect(filter).toContain('away_team.eq."Beşiktaş JK"');
    expect(filter).toContain('home_team.eq."B. Leverkusen"');
    expect(teamHistoryNameCandidates("Beşiktaş")).toContain("Beşiktaş JK");
    expect(teamHistoryNameCandidates("Ajax")).toContain("AFC Ajax");
    expect(teamHistoryNameCandidates("U. S. Gilloise")).toContain("Royale Union Saint-Gilloise");
    expect(teamHistoryNameCandidates("Nordsjælland")).toContain("FC Nordsjælland");
    expect(teamHistoryNameCandidates("Lyon")).toContain("Olympique Lyonnais");
    expect(teamHistoryNameCandidates("Marsilya")).toContain("Olympique de Marseille");
    expect(filter).not.toContain("ilike");
  });

  it("builds isolated exact-name filters for home and away history queries", () => {
    const homeFilter = buildTeamHistoryNameFilter("B. Leverkusen", "");
    const awayFilter = buildTeamHistoryNameFilter("", "Beşiktaş");

    expect(homeFilter).toContain('home_team.eq."B. Leverkusen"');
    expect(homeFilter).toContain('away_team.eq."Bayer 04 Leverkusen"');
    expect(homeFilter).not.toContain("Beşiktaş");
    expect(awayFilter).toContain('home_team.eq."Beşiktaş"');
    expect(awayFilter).toContain('away_team.eq."Beşiktaş JK"');
    expect(awayFilter).not.toContain("Leverkusen");
  });


  it("scopes the history RPC before raw event IDs are deduplicated", async () => {
    const { readFile } = await import("node:fs/promises");
    const migration = await readFile(
      "supabase/migrations/20261210010000_scope_match_history_to_bsd_provider.sql",
      "utf8",
    );
    expect(migration).toContain("where a.source_id='bsd'");
    expect(migration).toContain("where h.source_id='bsd'");
    expect(migration).toContain("where e.source_id='bsd'");
    expect(migration).toContain("distinct on (r.source_event_id)");
  });

  it("keeps preferred duplicate rows but quarantines conflicting event identities", () => {
    const preferred = [{
      id: "event-1", date: 100, leagueId: "league-1", homeId: "85",
      awayId: "92", homeGoals: 2, awayGoals: 1,
    }];
    const fallback = [
      { ...preferred[0]! },
      {
        id: "event-2", date: 200, leagueId: "league-1", homeId: "85",
        awayId: "92", homeGoals: 1, awayGoals: 0,
      },
      {
        id: "event-1", date: 100, leagueId: "league-1", homeId: "85",
        awayId: "92", homeGoals: 3, awayGoals: 1,
      },
    ];

    expect(mergeTeamHistoryRows(preferred, fallback).map(row => row.id)).toEqual(["event-2"]);
  });
});
