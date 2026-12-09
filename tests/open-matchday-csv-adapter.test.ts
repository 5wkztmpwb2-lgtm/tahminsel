import { describe, expect, it } from "vitest";
import { importOpenMatchdayResultsCsv } from "../src/domain/bets/open-matchday-csv-adapter.js";
import { pairExternalArchiveRecords } from "../src/domain/bets/external-archive-persistence.js";

const options = {
  sourceId: "open-matchday:TUR_1_super-lig:2627",
  competitionKey: "TR_1",
  seasonKey: "2026-27",
  sourceVersion: "2026-12-09",
  teamIdByNormalizedName: {
    "galatasaray": "team-gs",
    "fenerbahçe": "team-fb",
  },
};

describe("importOpenMatchdayResultsCsv", () => {
  it("maps final and half-time scores, team stats and half corner splits", () => {
    const csv = [
      "date,home,away,ft_home,ft_away,ht_home,ht_away,home_shots,away_shots,home_corners,away_corners,home_corners_1h,away_corners_1h,home_corners_2h,away_corners_2h,home_yellow,away_yellow",
      '2026-10-04,"Galatasaray","Fenerbahçe",2,1,1,0,14,8,7,3,4,1,3,2,2,4',
    ].join("\n");

    const result = importOpenMatchdayResultsCsv(csv, options);
    expect(result.acceptedRecords).toBe(1);
    expect(result.rejectedRows).toEqual([]);
    expect(result.sourceIdentities).toContainEqual(expect.objectContaining({
      provider: "open-matchday",
      providerMatchIdKind: "derived",
      providerScope: "TUR_1_super-lig:2627",
      sourceVersion: "2026-12-09",
      kickoffPrecision: "date_only",
      competitionKey: "TR_1",
      seasonKey: "2026-27",
    }));
    const paired = pairExternalArchiveRecords(result.records, result.sourceIdentities);
    expect(paired.items).toHaveLength(1);
    expect(paired.rejected).toEqual([]);
    expect(result.observations).toContainEqual(expect.objectContaining({
      subjectId: "team-gs", metric: "shots", value: 14, period: "full_time", authority: "secondary",
    }));
    expect(result.observations).toContainEqual(expect.objectContaining({
      subjectId: "team-gs", metric: "corners", value: 4, period: "first_half", authority: "secondary",
    }));
    expect(result.observations).toContainEqual(expect.objectContaining({
      subjectId: "team-fb", metric: "corners", value: 2, period: "second_half", authority: "secondary",
    }));
    expect(result.observations).toContainEqual(expect.objectContaining({
      subjectId: "team-gs", metric: "team_goals_scored", value: 1, period: "first_half",
    }));
  });

  it("keeps blank stat cells missing instead of turning them into zero", () => {
    const csv = [
      "date,home,away,ft_home,ft_away,home_shots,away_shots,home_corners,away_corners",
      "2026-10-04,Galatasaray,Fenerbahçe,2,1,,8,,3",
    ].join("\n");
    const result = importOpenMatchdayResultsCsv(csv, options);
    expect(result.acceptedRecords).toBe(1);
    expect(result.observations.some((item) => item.metric === "shots" && item.subjectId === "team-gs")).toBe(false);
    expect(result.observations.some((item) => item.metric === "corners" && item.subjectId === "team-gs")).toBe(false);
    expect(result.observations).toContainEqual(expect.objectContaining({
      metric: "shots", subjectId: "team-fb", value: 8,
    }));
  });

  it("rejects unresolved teams and duplicate fixtures without fuzzy matching", () => {
    const csv = [
      "date,home,away,ft_home,ft_away",
      "2026-10-04,Galatasaray SK,Fenerbahçe,2,1",
      "2026-10-04,Galatasaray,Fenerbahçe,2,1",
      "2026-10-04,Galatasaray,Fenerbahçe,2,1",
    ].join("\n");
    const result = importOpenMatchdayResultsCsv(csv, options);
    expect(result.acceptedRecords).toBe(1);
    expect(result.rejectedRows).toContainEqual({ row: 2, reason: "unresolved_team_date_or_final_score" });
    expect(result.rejectedRows).toContainEqual({ row: 4, reason: "duplicate_fixture_identity" });
  });

  it("rejects invalid and incomplete half-time scores", () => {
    const csv = [
      "date,home,away,ft_home,ft_away,ht_home,ht_away",
      "2026-10-04,Galatasaray,Fenerbahçe,2,1,1,",
      "2026-10-05,Galatasaray,Fenerbahçe,2,1,3,0",
    ].join("\n");
    const result = importOpenMatchdayResultsCsv(csv, options);
    expect(result.records).toHaveLength(0);
    expect(result.rejectedRows).toHaveLength(2);
  });

  it("supports quoted commas and escaped quotes in team names", () => {
    const csv = [
      "date,home,away,ft_home,ft_away",
      '2026-10-04,"Galatasaray, A.Ş.","Fenerbahçe ""B""",2,1',
    ].join("\n");
    const result = importOpenMatchdayResultsCsv(csv, {
      sourceId: options.sourceId,
      competitionKey: options.competitionKey,
      seasonKey: options.seasonKey,
      ...(options.sourceVersion ? { sourceVersion: options.sourceVersion } : {}),
      teamIdByNormalizedName: {
        "galatasaray, a.ş.": "team-gs",
        'fenerbahçe "b"': "team-fb",
      },
    });
    expect(result.acceptedRecords).toBe(1);
    expect(result.records[0]?.playedAt).toBe("2026-10-04");
    expect(result.records[0]?.sourceEventIdKind).toBe("derived");
  });

  it("rejects malformed CSV quoting and missing required columns", () => {
    const malformed = importOpenMatchdayResultsCsv(
      'date,home,away,ft_home,ft_away\n2026-10-04,"Galatasaray,Fenerbahçe,2,1',
      options,
    );
    expect(malformed.rejectedRows[0]?.reason).toBe("malformed_csv_quoting");

    const missing = importOpenMatchdayResultsCsv(
      "date,home,away,ft_home\n2026-10-04,Galatasaray,Fenerbahçe,2",
      options,
    );
    expect(missing.rejectedRows[0]?.reason).toBe("missing_required_columns:ft_away");
  });
});
