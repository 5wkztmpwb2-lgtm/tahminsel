import { describe, expect, it } from "vitest";
import { normalizeLegacyArchiveMatches } from "../../../src/domain/bets/legacy-archive-import-adapter.js";
import { mapImportedArchiveToObservations } from "../../../src/domain/bets/imported-archive-observation-adapter.js";

describe("normalizeLegacyArchiveMatches", () => {
  const options = {
    sourceId: "user-archive",
    teamIdByNormalizedName: {
      "galatasaray": "team-1",
      "fenerbahçe": "team-2",
    },
  };

  it("adapts the ArchiveMatch shape and keeps aggregate corners at match level", () => {
    const normalized = normalizeLegacyArchiveMatches([{
      home_team: "Galatasaray",
      away_team: "Fenerbahçe",
      home_goals: 2,
      away_goals: 1,
      ht_home_goals: 1,
      ht_away_goals: 0,
      match_date: "2025-02-24",
      stats: { korner: { total: 11 }, kart: { total: 5 } },
    }], options);

    expect(normalized.records).toHaveLength(1);
    expect(normalized.rejected).toEqual([]);
    expect(normalized.records[0]?.stats?.match?.full_time?.corners).toBe(11);
    expect(normalized.records[0]?.stats?.home).toBeUndefined();

    const observations = mapImportedArchiveToObservations(normalized.records);
    expect(observations.observations).toContainEqual(expect.objectContaining({
      metric: "corners",
      value: 11,
      authority: "secondary",
    }));
    expect(observations.observations.some((item) => item.metric === "yellow_cards" || item.metric === "red_cards")).toBe(false);
  });


  it("rejects incomplete half-time score pairs instead of silently importing a partial fixture", () => {
    const normalized = normalizeLegacyArchiveMatches([{
      home_team: "Galatasaray",
      away_team: "Fenerbahçe",
      home_goals: 2,
      away_goals: 1,
      ht_home_goals: 1,
      match_date: "2025-02-24",
    }], options);

    expect(normalized.records).toEqual([]);
    expect(normalized.rejected).toContainEqual({
      row: 1,
      reason: "invalid_or_incomplete_half_time_score",
    });
  });

  it("does not fuzzy-match unresolved team names", () => {
    const normalized = normalizeLegacyArchiveMatches([{
      home_team: "Galatasaray SK",
      away_team: "Unknown FC",
      home_goals: 2,
      away_goals: 0,
      match_date: "2025-02-24",
    }], options);

    expect(normalized.records).toEqual([]);
    expect(normalized.rejected[0]?.reason).toBe("team_id_date_or_full_time_score_unresolved");
  });

  it("rejects duplicate fixture identities instead of double-counting history", () => {
    const row = {
      home_team: "Galatasaray",
      away_team: "Fenerbahçe",
      home_goals: 2,
      away_goals: 1,
      match_date: "2025-02-24",
    };
    const normalized = normalizeLegacyArchiveMatches([row, row], options);

    expect(normalized.records).toHaveLength(1);
    expect(normalized.rejected).toContainEqual({
      row: 2,
      reason: "duplicate_fixture_identity",
    });
  });
});
