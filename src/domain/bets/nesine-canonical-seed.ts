import type { SourceIdentitySqlExecutor } from "./source-match-identity-persistence.js";

export interface SeededCanonicalMatch {
  matchUuid: string;
  identityUuid: string;
  identityStatus: "verified";
}

/**
 * Seeds a Tahminsel canonical UUID only from a persisted, explicitly mapped
 * primary Nesine fixture identity. The SQL function refuses other providers,
 * non-provider IDs, missing evidence, missing UTC kickoff and quarantined rows.
 */
export async function createCanonicalMatchFromNesineIdentity(
  executor: SourceIdentitySqlExecutor,
  identityUuid: string,
): Promise<SeededCanonicalMatch> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(identityUuid)) {
    throw new Error("A valid source identity UUID is required for canonical seeding");
  }
  const result = await executor.query(
    "select * from public.create_tahminsel_canonical_match_from_nesine_identity($1::uuid)",
    [identityUuid],
  );
  if (!result || typeof result !== "object" || !("rows" in result) ||
      !Array.isArray((result as { rows: unknown }).rows)) {
    throw new Error("Canonical seed executor must return a { rows } query result");
  }
  const rows = (result as { rows: Array<Record<string, unknown>> }).rows;
  const row = rows[0];
  if (rows.length !== 1 || typeof row?.match_uuid !== "string" ||
      row.identity_uuid !== identityUuid || row.identity_status !== "verified") {
    throw new Error("Nesine canonical seed did not return one verified canonical match");
  }
  return { matchUuid: row.match_uuid, identityUuid, identityStatus: "verified" };
}
