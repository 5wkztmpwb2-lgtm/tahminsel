import { describe, expect, it } from "vitest";
import { createCanonicalMatchFromNesineIdentity } from "../src/domain/bets/nesine-canonical-seed.js";
import type { SourceIdentitySqlExecutor } from "../src/domain/bets/source-match-identity-persistence.js";

describe("primary Nesine canonical match seeding", () => {
  it("creates a canonical UUID only through the guarded Nesine database function", async () => {
    const calls: Array<{ sql: string; values?: readonly unknown[] }> = [];
    const executor: SourceIdentitySqlExecutor = {
      async query(sql, values) {
        calls.push({ sql, ...(values ? { values } : {}) });
        return { rows: [{
          match_uuid: "44444444-4444-4444-8444-444444444444",
          identity_uuid: "11111111-1111-4111-8111-111111111111",
          identity_status: "verified",
        }] };
      },
    };
    const result = await createCanonicalMatchFromNesineIdentity(executor, "11111111-1111-4111-8111-111111111111");
    expect(result).toEqual({
      matchUuid: "44444444-4444-4444-8444-444444444444",
      identityUuid: "11111111-1111-4111-8111-111111111111",
      identityStatus: "verified",
    });
    expect(calls[0]?.sql).toContain("create_tahminsel_canonical_match_from_nesine_identity");
    expect(calls[0]?.values?.[0]).toBe("11111111-1111-4111-8111-111111111111");
  });

  it("rejects invalid UUIDs before database access", async () => {
    let calls = 0;
    const executor: SourceIdentitySqlExecutor = {
      async query() { calls += 1; return { rows: [] }; },
    };
    await expect(createCanonicalMatchFromNesineIdentity(executor, "not-a-uuid"))
      .rejects.toThrow("valid source identity UUID");
    expect(calls).toBe(0);
  });

  it("rejects an unverified database response", async () => {
    const executor: SourceIdentitySqlExecutor = {
      async query() {
        return { rows: [{
          match_uuid: null,
          identity_uuid: "11111111-1111-4111-8111-111111111111",
          identity_status: "quarantined",
        }] };
      },
    };
    await expect(createCanonicalMatchFromNesineIdentity(executor, "11111111-1111-4111-8111-111111111111"))
      .rejects.toThrow("one verified canonical match");
  });
});
