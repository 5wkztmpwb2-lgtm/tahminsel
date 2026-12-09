import type { ExternalMatchIdentity } from "./match-identity-registry.js";

export interface SourceIdentitySqlExecutor {
  query(sql: string, values?: readonly unknown[]): Promise<unknown>;
}
export type PersistedSourceIdentityStatus = "unmatched" | "candidate" | "verified" | "quarantined";
export interface PersistedSourceIdentity {
  identityUuid: string;
  identityStatus: PersistedSourceIdentityStatus;
  matchUuid: string | null;
}
interface SourceIdentityRow {
  identity_uuid?: unknown;
  identity_status?: unknown;
  match_uuid?: unknown;
}
function rowsFrom(result: unknown): SourceIdentityRow[] {
  if (!result || typeof result !== "object" || !("rows" in result) ||
      !Array.isArray((result as { rows: unknown }).rows)) {
    throw new Error("Source identity SQL executor must return a { rows } query result");
  }
  return (result as { rows: SourceIdentityRow[] }).rows;
}
function persisted(row: SourceIdentityRow): PersistedSourceIdentity {
  if (typeof row.identity_uuid !== "string" ||
      !["unmatched", "candidate", "verified", "quarantined"].includes(String(row.identity_status)) ||
      (row.match_uuid !== null && typeof row.match_uuid !== "string")) {
    throw new Error("Database returned an invalid source identity row");
  }
  return {
    identityUuid: row.identity_uuid,
    identityStatus: row.identity_status as PersistedSourceIdentityStatus,
    matchUuid: typeof row.match_uuid === "string" ? row.match_uuid : null,
  };
}
function validateIdentity(identity: ExternalMatchIdentity): void {
  if (!identity || !identity.provider?.trim() || !identity.providerScope?.trim() ||
      !identity.providerMatchId?.trim() || !identity.competitionKey?.trim() ||
      !identity.seasonKey?.trim() || !identity.homeTeamId?.trim() ||
      !identity.awayTeamId?.trim() || identity.homeTeamId === identity.awayTeamId) {
    throw new Error("Source identity requires provider namespace, competition, season and distinct resolved teams");
  }
  if (identity.providerMatchIdKind !== undefined &&
      identity.providerMatchIdKind !== "provider" && identity.providerMatchIdKind !== "derived") {
    throw new Error("Source match ID kind must be provider or derived");
  }
  if (!["exact", "minute", "date_only", "unknown"].includes(identity.kickoffPrecision)) {
    throw new Error("Invalid source kickoff precision");
  }
  if (identity.kickoffPrecision === "exact" || identity.kickoffPrecision === "minute") {
    if (!identity.kickoffAt || !Number.isFinite(Date.parse(identity.kickoffAt))) {
      throw new Error("Exact/minute source kickoff requires a valid timestamp");
    }
  }
  if (identity.evidence !== undefined &&
      (typeof identity.evidence !== "object" || identity.evidence === null || Array.isArray(identity.evidence))) {
    throw new Error("Source identity evidence must be an object");
  }
}

/** Upserts one namespaced provider identity. The database quarantines metadata conflicts. */
export async function persistSourceMatchIdentity(
  executor: SourceIdentitySqlExecutor,
  identity: ExternalMatchIdentity,
): Promise<PersistedSourceIdentity> {
  validateIdentity(identity);
  const result = await executor.query(
    `select * from public.upsert_tahminsel_source_match_identity(
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16
    )`,
    [
      identity.provider.trim(),
      identity.providerScope.trim(),
      identity.providerMatchIdKind ?? "derived",
      identity.providerMatchId.trim(),
      identity.sourceVersion ?? null,
      identity.providerCompetitionId ?? null,
      identity.providerSeasonId ?? null,
      identity.providerHomeTeamId ?? null,
      identity.providerAwayTeamId ?? null,
      identity.competitionKey,
      identity.seasonKey,
      identity.homeTeamId,
      identity.awayTeamId,
      identity.kickoffAt ?? null,
      identity.kickoffPrecision,
      identity.evidence ?? {},
    ],
  );
  const rows = rowsFrom(result);
  if (rows.length !== 1) throw new Error("Source identity upsert must return exactly one row");
  return persisted(rows[0] ?? {});
}

/** Sequential by design: duplicate source IDs are resolved deterministically by the database. */
export async function persistSourceMatchIdentities(
  executor: SourceIdentitySqlExecutor,
  identities: readonly ExternalMatchIdentity[],
): Promise<PersistedSourceIdentity[]> {
  if (!Array.isArray(identities)) throw new Error("Source identities must be an array");
  const results: PersistedSourceIdentity[] = [];
  for (const identity of identities) {
    results.push(await persistSourceMatchIdentity(executor, identity));
  }
  return results;
}

/** Explicit human-reviewed link; the database rejects unconfirmed or mismatched canonical fixtures. */
export async function verifySourceMatchIdentity(
  executor: SourceIdentitySqlExecutor,
  identityUuid: string,
  canonicalMatchUuid: string,
  reviewEvidence: Readonly<Record<string, unknown>>,
): Promise<PersistedSourceIdentity> {
  if (!identityUuid.trim() || !canonicalMatchUuid.trim() ||
      !reviewEvidence || typeof reviewEvidence !== "object" ||
      Array.isArray(reviewEvidence) || Object.keys(reviewEvidence).length === 0) {
    throw new Error("Identity verification requires both UUIDs and non-empty review evidence");
  }
  const result = await executor.query(
    "select * from public.verify_tahminsel_source_match_identity($1::uuid, $2::uuid, $3::jsonb)",
    [identityUuid, canonicalMatchUuid, reviewEvidence],
  );
  const rows = rowsFrom(result);
  if (rows.length !== 1) throw new Error("Identity verification must return exactly one row");
  return persisted(rows[0] ?? {});
}
