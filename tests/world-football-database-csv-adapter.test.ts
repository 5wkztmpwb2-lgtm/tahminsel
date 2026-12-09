import { describe, expect, it } from "vitest";
import { importWorldFootballDatabaseCsv } from "../src/domain/bets/world-football-database-csv-adapter.js";
import { pairExternalArchiveRecords } from "../src/domain/bets/external-archive-persistence.js";
import { compareExternalMatchIdentities } from "../src/domain/bets/match-identity-registry.js";

const options = {
  datasetRelease: "v1.0.0-2026-11-21",
  competitionKeyBySourceId: { "39": "ENG_1", "140": "ESP_1" },
  seasonKeyByCompetitionAndSourceSeason: { "39::2025-26": "ENG_1:2025-26", "140::2025-26": "ESP_1:2025-26" },
  teamIdByExactSourceName: { "Liverpool": "team-liverpool", "Chelsea": "team-chelsea" },
};
const csv = [
  "match_id,competition_id,season,date,home_team,away_team,home_goals,away_goals,ht_home_goals,ht_away_goals,upstream_source,upstream_source_url,upstream_licence,notes",
  "wfd-9001,39,2025-26,2026-03-10,Liverpool,Chelsea,2,1,1,0,openfootball,https://github.com/openfootball,CC0-1.0,",
].join("\n");

describe("World Football Database CSV import", () => {
  it("scopes IDs to a fixed dataset release and preserves source lineage", () => {
    const result = importWorldFootballDatabaseCsv(csv, options);
    expect(result.acceptedRecords).toBe(1);
    const paired = pairExternalArchiveRecords(result.records, result.sourceIdentities);
    expect(paired.items).toHaveLength(1);
    expect(paired.rejected).toEqual([]);
    expect(result.records[0]).toEqual(expect.objectContaining({
      sourceId: "world-football-database@release:v1.0.0-2026-11-21:competition:39",
      sourceEventId: "wfd-9001",
      sourceEventIdKind: "provider",
      matchId: "wfd-9001",
      homeTeamId: "team-liverpool",
      awayTeamId: "team-chelsea",
      fullTimeScore: { home: 2, away: 1 },
      halfTimeScore: { home: 1, away: 0 },
    }));
    expect(result.sourceIdentities[0]).toEqual(expect.objectContaining({
      provider: "world-football-database",
      providerMatchId: "wfd-9001",
      providerMatchIdKind: "provider",
      providerScope: "release:v1.0.0-2026-11-21:competition:39",
      sourceVersion: "v1.0.0-2026-11-21",
      kickoffPrecision: "date_only",
      evidence: expect.objectContaining({
        upstreamSource: "openfootball",
        upstreamSourceUrl: "https://github.com/openfootball",
        upstreamLicence: "CC0-1.0",
      }),
    }));
    expect(result.observations).toContainEqual(expect.objectContaining({
      metric: "team_goals_scored", subjectId: "team-liverpool", value: 2, authority: "secondary",
    }));
  });

  it("never cross-links date-only records to another provider", () => {
    const source = importWorldFootballDatabaseCsv(csv, options).sourceIdentities[0];
    expect(source).toBeDefined();
    if (!source) throw new Error("Expected source identity");
    expect(compareExternalMatchIdentities(source, {
      ...source,
      provider: "nesine",
      providerMatchId: "N-2026-001",
      providerScope: "bulletin-2026-03-10",
      kickoffAt: "2026-03-10T19:00:00Z",
      kickoffPrecision: "exact",
    })).toEqual({ decision: "do_not_link", reason: "exact_kickoff_required_date_only_is_unsafe" });
  });

  it("does not consider the same source ID from different releases the same record", () => {
    const source = importWorldFootballDatabaseCsv(csv, options).sourceIdentities[0];
    expect(source).toBeDefined();
    if (!source) throw new Error("Expected source identity");
    expect(compareExternalMatchIdentities(source, {
      ...source, providerScope: "release:v1.0.1-2026-12-01:competition:39", sourceVersion: "v1.0.1-2026-12-01",
    })).toEqual({ decision: "do_not_link", reason: "same_provider_ids_or_scopes_differ" });
  });

  it("keeps the same source match ID separate across competition tables", () => {
    const secondCompetition = csv.replace("39,2025-26", "140,2025-26");
    const result = importWorldFootballDatabaseCsv([csv.split("\n")[0], csv.split("\n")[1], secondCompetition.split("\n")[1]].join("\n"), options);
    expect(result.rejectedRows).toEqual([]);
    expect(result.records).toHaveLength(2);
    expect(result.acceptedRecords).toBe(2);
    expect(result.sourceIdentities.map(x => x.providerScope)).toEqual([
      "release:v1.0.0-2026-11-21:competition:39",
      "release:v1.0.0-2026-11-21:competition:140",
    ]);
  });

  it("rejects rows without documented CC0 upstream provenance", () => {
    const invalid = csv.replace("CC0-1.0", "CC BY-SA 4.0");
    const result = importWorldFootballDatabaseCsv(invalid, options);
    expect(result.acceptedRecords).toBe(0);
    expect(result.rejectedRows).toContainEqual({ row: 2, reason: "unresolved_mapping_result_or_cc0_provenance" });
  });

  it("keeps equal match IDs separate when their competition IDs differ", () => {
    const otherCompetition = csv.replace("wfd-9001,39,", "wfd-9001,40,");
    const result = importWorldFootballDatabaseCsv(csv + "\n" + otherCompetition.split("\n")[1], {
      ...options,
      competitionKeyBySourceId: { "39": "ENG_1", "40": "ENG_2" },
      seasonKeyByCompetitionAndSourceSeason: {
        "39::2025-26": "ENG_1:2025-26",
        "40::2025-26": "ENG_2:2025-26",
      },
    });
    expect(result.rejectedRows).toEqual([]);
    expect(result.records.map(x => x.sourceId)).toEqual([
      "world-football-database@release:v1.0.0-2026-11-21:competition:39",
      "world-football-database@release:v1.0.0-2026-11-21:competition:40",
    ]);
    expect(result.sourceIdentities[0]?.providerScope).not.toBe(result.sourceIdentities[1]?.providerScope);
    const paired = pairExternalArchiveRecords(result.records, result.sourceIdentities);
    expect(paired.items).toHaveLength(2);
    expect(paired.rejected).toEqual([]);
    expect(result.acceptedRecords).toBe(2);
  });

  it("rejects fuzzy team names, missing dates, invalid scores and duplicate IDs", () => {
    const rows = [
      csv.split("\n")[0],
      csv.split("\n")[1],
      "wfd-9002,39,2025-26,2026-03-11,Liverpool FC,Chelsea,1,0,1,0,,,,",
      "wfd-9003,39,2026-03-12,Liverpool,Chelsea,1,0,1,0,,,,",
      "wfd-9004,39,2025-26,,Liverpool,Chelsea,1,0,1,0,,,,",
      "wfd-9001,39,2025-26,2026-03-10,Liverpool,Chelsea,2,1,1,0,openfootball,https://github.com/openfootball,CC0-1.0,",
    ].join("\n");
    const result = importWorldFootballDatabaseCsv(rows, options);
    expect(result.acceptedRecords).toBe(1);
    expect(result.rejectedRows).toContainEqual({ row: 3, reason: "unresolved_mapping_result_or_cc0_provenance" });
    expect(result.rejectedRows).toContainEqual({ row: 4, reason: "unresolved_mapping_result_or_cc0_provenance" });
    expect(result.rejectedRows).toContainEqual({ row: 5, reason: "unresolved_mapping_result_or_cc0_provenance" });
    expect(result.rejectedRows).toContainEqual({ row: 6, reason: "duplicate_match_id_within_competition_release" });
  });
});
