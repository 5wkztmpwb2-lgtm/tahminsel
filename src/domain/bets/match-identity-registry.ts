/**
 * Cross-provider football match identity guard.
 * Provider IDs are namespaced and are never copied into Tahminsel's canonical match ID.
 * Cross-provider similarities produce review candidates only.
 */
export type KickoffPrecision = "exact" | "minute" | "date_only" | "unknown";
export interface ExternalMatchIdentity {
  provider: string; providerMatchId: string; providerScope: string; providerMatchIdKind?: "provider" | "derived"; sourceVersion?: string;
  providerCompetitionId?: string; providerSeasonId?: string; providerHomeTeamId?: string; providerAwayTeamId?: string;
  evidence?: Readonly<Record<string, string | number | boolean | null>>;
  competitionKey: string; seasonKey: string; homeTeamId: string; awayTeamId: string;
  kickoffAt?: string; kickoffPrecision: KickoffPrecision;
}
export interface CanonicalMatchLink { canonicalMatchId: string; identity: ExternalMatchIdentity; }
export type IdentityDecision =
  | { decision: "same_source_record"; reason: "same_namespaced_provider_id" }
  | { decision: "review_candidate"; reason: "cross_source_fingerprint_matches"; fields: string[] }
  | { decision: "quarantine"; reason: "same_provider_id_identity_metadata_conflict" | "same_provider_id_kickoff_conflict" }
  | { decision: "do_not_link"; reason: string };
function clean(value: string): string { return value.trim().toLocaleLowerCase("en-US"); }
export function sourceIdentityKey(identity: ExternalMatchIdentity): string {
  return [clean(identity.provider), clean(identity.providerScope), identity.providerMatchIdKind ?? "derived", identity.providerMatchId.trim()].join("::");
}
function validExactKickoff(identity: ExternalMatchIdentity): string | undefined {
  if (identity.kickoffPrecision !== "exact" || !identity.kickoffAt) return undefined;
  const timestamp = Date.parse(identity.kickoffAt);
  if (!Number.isFinite(timestamp)) return undefined;
  return new Date(timestamp).toISOString();
}
/** Cross-provider agreement can only create a review candidate, never an auto-link. */
export function compareExternalMatchIdentities(left: ExternalMatchIdentity, right: ExternalMatchIdentity): IdentityDecision {
  if (clean(left.provider) === clean(right.provider)) {
    if (sourceIdentityKey(left) !== sourceIdentityKey(right)) {
      return { decision: "do_not_link", reason: "same_provider_ids_or_scopes_differ" };
    }
    const identityFields = [
      ["competitionKey", left.competitionKey, right.competitionKey],
      ["seasonKey", left.seasonKey, right.seasonKey],
      ["homeTeamId", left.homeTeamId, right.homeTeamId],
      ["awayTeamId", left.awayTeamId, right.awayTeamId],
      ["providerCompetitionId", left.providerCompetitionId, right.providerCompetitionId],
      ["providerSeasonId", left.providerSeasonId, right.providerSeasonId],
      ["providerHomeTeamId", left.providerHomeTeamId, right.providerHomeTeamId],
      ["providerAwayTeamId", left.providerAwayTeamId, right.providerAwayTeamId],
    ] as const;
    if (identityFields.some(([, a, b]) => Boolean(a && b && a !== b))) {
      return { decision: "quarantine", reason: "same_provider_id_identity_metadata_conflict" };
    }
    const leftExact = validExactKickoff(left), rightExact = validExactKickoff(right);
    if (leftExact && rightExact && leftExact !== rightExact) {
      return { decision: "quarantine", reason: "same_provider_id_kickoff_conflict" };
    }
    return { decision: "same_source_record", reason: "same_namespaced_provider_id" };
  }
  if (!left.competitionKey.trim() || left.competitionKey !== right.competitionKey) return { decision: "do_not_link", reason: "competition_mismatch_or_missing" };
  if (!left.seasonKey.trim() || left.seasonKey !== right.seasonKey) return { decision: "do_not_link", reason: "season_mismatch_or_missing" };
  if (!left.homeTeamId.trim() || !right.homeTeamId.trim() || !left.awayTeamId.trim() || !right.awayTeamId.trim()) return { decision: "do_not_link", reason: "unresolved_team_identity" };
  if (left.homeTeamId !== right.homeTeamId || left.awayTeamId !== right.awayTeamId) return { decision: "do_not_link", reason: "home_away_team_identity_mismatch" };
  const leftKickoff = validExactKickoff(left), rightKickoff = validExactKickoff(right);
  if (!leftKickoff || !rightKickoff) return { decision: "do_not_link", reason: "exact_kickoff_required_date_only_is_unsafe" };
  if (leftKickoff !== rightKickoff) return { decision: "do_not_link", reason: "kickoff_mismatch" };
  return { decision: "review_candidate", reason: "cross_source_fingerprint_matches", fields: ["competitionKey", "seasonKey", "homeTeamId", "awayTeamId", "kickoffAt"] };
}
/** Detects one provider event attached to more than one canonical match. */
export function findSourceIdentityCollisions(links: readonly CanonicalMatchLink[]): string[] {
  const canonicalBySourceKey = new Map<string, string>(), collisions = new Set<string>();
  for (const link of links) {
    const key = sourceIdentityKey(link.identity), existing = canonicalBySourceKey.get(key);
    if (existing !== undefined && existing !== link.canonicalMatchId) collisions.add(key);
    else canonicalBySourceKey.set(key, link.canonicalMatchId);
  }
  return [...collisions].sort();
}
