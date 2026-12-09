import { describe, expect, it } from "vitest";
import {
  createPostgresExternalArchivePersistence,
  pairExternalArchiveRecords,
  persistExternalArchiveAdapterResult,
  type ExternalArchivePostgresExecutor,
} from "../src/domain/bets/external-archive-persistence.js";
import type { ExternalMatchIdentity } from "../src/domain/bets/match-identity-registry.js";
import type { ImportedArchiveMatch } from "../src/domain/bets/imported-archive-observation-adapter.js";

const identity: ExternalMatchIdentity = {
  provider: "world-football-database",
  providerMatchId: "wfd-9001",
  providerMatchIdKind: "provider",
  providerScope: "release:v1.0.0:competition:39",
  sourceVersion: "v1.0.0",
  providerCompetitionId: "39",
  providerSeasonId: "2025-26",
  providerHomeTeamId: "Liverpool",
  providerAwayTeamId: "Chelsea",
  competitionKey: "ENG_1",
  seasonKey: "ENG_1:2025-26",
  homeTeamId: "team-liverpool",
  awayTeamId: "team-chelsea",
  kickoffPrecision: "date_only",
  evidence: { upstreamLicence: "CC0-1.0" },
};
const record: ImportedArchiveMatch = {
  sourceId: "world-football-database@release:v1.0.0:competition:39",
  sourceEventId: "wfd-9001",
  sourceEventIdKind: "provider",
  matchId: "wfd-9001",
  playedAt: "2026-03-10",
  homeTeamId: "team-liverpool",
  awayTeamId: "team-chelsea",
  fullTimeScore: { home: 2, away: 1 },
  halfTimeScore: { home: 1, away: 0 },
};

describe("external archive identity pairing and persistence", () => {
  it("pairs only by exact provider namespace, ID kind and source event ID", () => {
    const result = pairExternalArchiveRecords([record], [identity]);
    expect(result.items).toEqual([{ identity, record }]);
    expect(result.rejected).toEqual([]);
  });

  it("does not confuse a derived row key with a provider-issued match ID", () => {
    const result = pairExternalArchiveRecords(
      [{ ...record, sourceEventIdKind: "derived" }],
      [identity],
    );
    expect(result.items).toEqual([]);
    expect(result.rejected).toContainEqual({ row: 1, reason: "exact_provider_identity_not_found" });
    expect(result.rejected).toContainEqual({ row: 0, reason: "source_identity_without_archive_record" });
  });

  it("uses the source's release/league scope when identical numeric IDs exist in multiple scopes", () => {
    const openLigaRecord = {
      ...record,
      sourceId: "openligadb@bl1:2025",
      sourceEventId: "70001",
      matchId: "70001",
    };
    const first = {
      ...(() => { const { sourceVersion: _sourceVersion, ...withoutVersion } = identity; void _sourceVersion; return withoutVersion; })(),
      provider: "openligadb", providerMatchId: "70001", providerScope: "bl1:2025",
    };
    const second = {
      ...first, providerScope: "eredivisie:2025", competitionKey: "NL_1",
      seasonKey: "NL_1:2025-26", homeTeamId: "team-ajax",
    };
    const result = pairExternalArchiveRecords([openLigaRecord], [first, second]);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.identity.providerScope).toBe("bl1:2025");
    expect(result.rejected).toContainEqual({ row: 0, reason: "source_identity_without_archive_record" });
  });

  it("attaches validated goal timing only to its exact source event", () => {
    const timing = { sourceId: record.sourceId, sourceEventId: "wfd-9001", minutes: [12, 47, 80], firstGoalMinute: 12 };
    const result = pairExternalArchiveRecords([record], [identity], [timing]);
    expect(result.items[0]?.goalTiming).toEqual(timing);
  });

  it("does not attach same-looking goal timing from another provider namespace", () => {
    const timing = { sourceId: "another-provider@release-1", sourceEventId: "wfd-9001", minutes: [12], firstGoalMinute: 12 };
    const result = pairExternalArchiveRecords([record], [identity], [timing]);
    expect(result.items[0]?.goalTiming).toBeUndefined();
    expect(result.rejected).toContainEqual({ row: 0, reason: "goal_timing_without_archive_record" });
  });

  it("rejects duplicate identities and duplicate archive records", () => {
    const duplicateIdentity = pairExternalArchiveRecords([record], [identity, { ...identity }]);
    expect(duplicateIdentity.items).toEqual([]);
    expect(duplicateIdentity.rejected).toContainEqual({ row: 0, reason: "duplicate_source_identity_key" });
    const duplicateRecord = pairExternalArchiveRecords([record, record], [identity]);
    expect(duplicateRecord.items).toHaveLength(1);
    expect(duplicateRecord.rejected).toContainEqual({ row: 2, reason: "duplicate_archive_record_for_source_identity" });
  });

  it("upserts source identity and a secondary versioned archive record without assigning a canonical UUID", async () => {
    const calls: Array<{ sql: string; values?: readonly unknown[] }> = [];
    const executor: ExternalArchivePostgresExecutor = {
      async query(sql, values) {
        calls.push({ sql, ...(values ? { values } : {}) });
        if (sql.includes("upsert_tahminsel_source_match_identity")) {
          return { rows: [{ identity_uuid: "identity-uuid-1", identity_status: "unmatched" }] };
        }
        return { rows: [{ archive_record_uuid: "archive-uuid-1" }] };
      },
    };
    const persistence = createPostgresExternalArchivePersistence(executor);
    const result = await persistence.persist([{ identity, record }]);
    expect(result).toEqual({
      persistedCount: 1, quarantinedCount: 0, identityUuids: ["identity-uuid-1"],
    });
    expect(calls).toHaveLength(2);
    expect(calls[0]?.sql).toContain("upsert_tahminsel_source_match_identity");
    expect(calls[0]?.sql).not.toContain("match_uuid");
    expect(calls[1]?.sql).toContain("'secondary'");
    expect(calls[1]?.values?.[7]).toBe("{}");
    expect(calls[1]?.values?.[8]).toBeNull();
  });

  it("pairs and persists a complete adapter result in one ingestion call", async () => {
    const executor: ExternalArchivePostgresExecutor = {
      async query(sql) {
        return sql.includes("upsert_tahminsel_source_match_identity")
          ? { rows: [{ identity_uuid: "identity-uuid-4", identity_status: "unmatched" }] }
          : { rows: [{ archive_record_uuid: "archive-uuid-4" }] };
      },
    };
    const result = await persistExternalArchiveAdapterResult(executor, {
      records: [record], sourceIdentities: [identity],
    });
    expect(result.pairing.items).toHaveLength(1);
    expect(result.pairing.rejected).toEqual([]);
    expect(result.persistence.persistedCount).toBe(1);
  });

  it("quarantines metadata conflicts without overwriting an existing archive snapshot", async () => {
    const calls: string[] = [];
    const executor: ExternalArchivePostgresExecutor = {
      async query(sql) {
        calls.push(sql);
        return { rows: [{ identity_uuid: "identity-uuid-2", identity_status: "quarantined" }] };
      },
    };
    const result = await createPostgresExternalArchivePersistence(executor).persist([{ identity, record }]);
    expect(result).toEqual({
      persistedCount: 0, quarantinedCount: 1, identityUuids: ["identity-uuid-2"],
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toContain("upsert_tahminsel_source_match_identity");
    expect(calls.some(sql => sql.includes("INSERT INTO public.tahminsel_external_archive_records"))).toBe(false);
  });

  it("uses the supplied transaction boundary when available", async () => {
    let transactionCalls = 0;
    const inner: ExternalArchivePostgresExecutor = {
      async query(sql) {
        return sql.includes("upsert_tahminsel_source_match_identity")
          ? { rows: [{ identity_uuid: "identity-uuid-3", identity_status: "unmatched" }] }
          : { rows: [{ archive_record_uuid: "archive-uuid-3" }] };
      },
    };
    const executor: ExternalArchivePostgresExecutor = {
      ...inner,
      async transaction(work) {
        transactionCalls += 1;
        return work(inner);
      },
    };
    await createPostgresExternalArchivePersistence(executor).persist([{ identity, record }]);
    expect(transactionCalls).toBe(1);
  });
});
