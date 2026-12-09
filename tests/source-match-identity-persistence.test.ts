import { describe, expect, it } from "vitest";
import {
  persistSourceMatchIdentity,
  persistSourceMatchIdentities,
  verifySourceMatchIdentity,
  type SourceIdentitySqlExecutor,
} from "../src/domain/bets/source-match-identity-persistence.js";
import type { ExternalMatchIdentity } from "../src/domain/bets/match-identity-registry.js";

const identity: ExternalMatchIdentity = {
  provider: "world-football-database",
  providerMatchId: "wfd-22",
  providerScope: "release:v1.0.0",
  competitionKey: "ENG_1",
  seasonKey: "2025-26",
  homeTeamId: "team-home",
  awayTeamId: "team-away",
  kickoffPrecision: "date_only",
  evidence: { upstreamLicence: "CC0-1.0" },
};

function fakeExecutor(rows: unknown[] = [{
  identity_uuid: "11111111-1111-4111-8111-111111111111",
  identity_status: "unmatched",
  match_uuid: null,
}]) {
  const calls: Array<{ sql: string; values?: readonly unknown[] }> = [];
  const executor: SourceIdentitySqlExecutor = {
    async query(sql, values) {
      calls.push({ sql, ...(values ? { values } : {}) });
      return { rows };
    },
  };
  return { executor, calls };
}

describe("source match identity persistence", () => {
  it("persists source IDs as separate, default-derived identities without assigning canonical UUIDs", async () => {
    const { executor, calls } = fakeExecutor();
    const result = await persistSourceMatchIdentity(executor, identity);
    expect(result).toEqual({
      identityUuid: "11111111-1111-4111-8111-111111111111",
      identityStatus: "unmatched",
      matchUuid: null,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.sql).toContain("upsert_tahminsel_source_match_identity");
    expect(calls[0]?.values?.[0]).toBe("world-football-database");
    expect(calls[0]?.values?.[1]).toBe("release:v1.0.0");
    expect(calls[0]?.values?.[2]).toBe("derived");
    expect(calls[0]?.values?.[3]).toBe("wfd-22");
  });

  it("surfaces database-detected source ID collisions as quarantined", async () => {
    const { executor } = fakeExecutor([{
      identity_uuid: "22222222-2222-4222-8222-222222222222",
      identity_status: "quarantined",
      match_uuid: null,
    }]);
    const result = await persistSourceMatchIdentity(executor, {
      ...identity, providerMatchIdKind: "provider",
    });
    expect(result.identityStatus).toBe("quarantined");
    expect(result.matchUuid).toBeNull();
  });

  it("persists a batch sequentially and preserves returned identity order", async () => {
    const calls: string[] = [];
    let next = 0;
    const executor: SourceIdentitySqlExecutor = {
      async query(sql) {
        calls.push(sql);
        next += 1;
        return { rows: [{
          identity_uuid: `00000000-0000-4000-8000-${String(next).padStart(12, "0")}`,
          identity_status: "unmatched",
          match_uuid: null,
        }] };
      },
    };
    const results = await persistSourceMatchIdentities(executor, [identity, { ...identity, providerMatchId: "wfd-23" }]);
    expect(calls).toHaveLength(2);
    expect(results).toHaveLength(2);
    expect(results[0]?.identityUuid).not.toBe(results[1]?.identityUuid);
  });

  it("requires explicit review evidence before verification and delegates canonical checks to SQL", async () => {
    const { executor, calls } = fakeExecutor([{
      identity_uuid: "11111111-1111-4111-8111-111111111111",
      identity_status: "verified",
      match_uuid: "33333333-3333-4333-8333-333333333333",
    }]);
    await expect(verifySourceMatchIdentity(executor, "identity", "canonical", {})).rejects.toThrow("non-empty review evidence");
    expect(calls).toHaveLength(0);
    const result = await verifySourceMatchIdentity(executor,
      "11111111-1111-4111-8111-111111111111",
      "33333333-3333-4333-8333-333333333333",
      { reviewer: "owner", sourceProof: "manual-fixture-check" });
    expect(result.identityStatus).toBe("verified");
    expect(calls[0]?.sql).toContain("verify_tahminsel_source_match_identity");
  });

  it("rejects missing team mappings before any database write", async () => {
    const { executor, calls } = fakeExecutor();
    await expect(persistSourceMatchIdentity(executor, {
      ...identity, homeTeamId: "", awayTeamId: "",
    })).rejects.toThrow("distinct resolved teams");
    expect(calls).toHaveLength(0);
  });
});
