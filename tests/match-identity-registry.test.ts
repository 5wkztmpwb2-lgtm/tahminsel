import { describe, expect, it } from "vitest";
import { compareExternalMatchIdentities, findSourceIdentityCollisions, sourceIdentityKey, type ExternalMatchIdentity } from "../src/domain/bets/match-identity-registry.js";
const base: ExternalMatchIdentity = {
  provider: "11footy", providerMatchId: "match-8841", providerMatchIdKind: "provider", providerScope: "ENG_1:2026-27",
  providerCompetitionId: "ENG_1", providerSeasonId: "2026-27", providerHomeTeamId: "source-liv", providerAwayTeamId: "source-che",
  competitionKey: "ENG_1", seasonKey: "2026-27", homeTeamId: "team-liv", awayTeamId: "team-che",
  kickoffAt: "2026-12-10T19:00:00Z", kickoffPrecision: "exact",
};
describe("cross-provider match identity safety", () => {
  it("namespaces IDs by provider and scope", () => {
    expect(sourceIdentityKey({ ...base, providerMatchId: "123" })).not.toBe(sourceIdentityKey({ ...base, provider: "openligadb", providerMatchId: "123" }));
    expect(sourceIdentityKey({ ...base, providerMatchId: "123", providerScope: "league-a:2026" })).not.toBe(sourceIdentityKey({ ...base, providerMatchId: "123", providerScope: "league-b:2026" }));
  });
  it("defaults an untyped source identifier to the derived namespace", () => {
    const untyped = { ...base, providerMatchIdKind: undefined };
    expect(sourceIdentityKey(untyped)).toBe(sourceIdentityKey({ ...base, providerMatchIdKind: "derived" }));
    expect(sourceIdentityKey(untyped)).not.toBe(sourceIdentityKey({ ...base, providerMatchIdKind: "provider" }));
  });

  it("does not confuse a derived row key with a provider-issued ID", () => {
    expect(compareExternalMatchIdentities(
      { ...base, providerMatchIdKind: "provider" },
      { ...base, providerMatchIdKind: "derived" },
    )).toEqual({ decision: "do_not_link", reason: "same_provider_ids_or_scopes_differ" });
  });
  it("recognizes the same namespaced source event", () => {
    expect(compareExternalMatchIdentities(base, { ...base })).toEqual({ decision: "same_source_record", reason: "same_namespaced_provider_id" });
    expect(compareExternalMatchIdentities(base, { ...base, providerMatchId: "other-id" }).decision).toBe("do_not_link");
  });
  it("makes exact cross-source agreement a review candidate, not an automatic link", () => {
    expect(compareExternalMatchIdentities(base, { ...base, provider: "openligadb", providerMatchId: "987654", providerScope: "bl1:2026-27" })).toEqual({
      decision: "review_candidate", reason: "cross_source_fingerprint_matches",
      fields: ["competitionKey", "seasonKey", "homeTeamId", "awayTeamId", "kickoffAt"],
    });
  });
  it("quarantines a reused source ID when its team or competition metadata changes", () => {
    expect(compareExternalMatchIdentities(base, {
      ...base, homeTeamId: "different-team",
    })).toEqual({ decision: "do_not_link", reason: "same_provider_id_identity_metadata_conflict" });
    expect(compareExternalMatchIdentities(base, {
      ...base, providerCompetitionId: "different-source-competition",
    })).toEqual({ decision: "do_not_link", reason: "same_provider_id_identity_metadata_conflict" });
  });

  it("quarantines a reused source ID when its exact kickoff changes", () => {
    expect(compareExternalMatchIdentities(base, {
      ...base, kickoffAt: "2026-12-10T20:00:00Z",
    })).toEqual({ decision: "do_not_link", reason: "same_provider_id_kickoff_conflict" });
  });

  it("refuses date-only feeds", () => {
    const { kickoffAt: _baseKickoff, ...dateOnlyBase } = base;
    const { provider: _provider, providerMatchId: _id, ...otherDateOnlyBase } = dateOnlyBase;
    expect(compareExternalMatchIdentities(
      { ...dateOnlyBase, kickoffPrecision: "date_only" },
      { ...otherDateOnlyBase, provider: "football-data", providerMatchId: "fd-77", kickoffPrecision: "date_only" },
    )).toEqual({ decision: "do_not_link", reason: "exact_kickoff_required_date_only_is_unsafe" });
  });
  it("keeps home/away order significant", () => {
    expect(compareExternalMatchIdentities(base, { ...base, provider: "statsbomb", providerMatchId: "sb-77", homeTeamId: "team-che", awayTeamId: "team-liv" })).toEqual({ decision: "do_not_link", reason: "home_away_team_identity_mismatch" });
  });
  it("rejects competition, season and kickoff mismatches", () => {
    expect(compareExternalMatchIdentities(base, { ...base, provider: "p2", providerMatchId: "2", seasonKey: "2025-26" }).reason).toBe("season_mismatch_or_missing");
    expect(compareExternalMatchIdentities(base, { ...base, provider: "p2", providerMatchId: "2", competitionKey: "ENG_2" }).reason).toBe("competition_mismatch_or_missing");
    expect(compareExternalMatchIdentities(base, { ...base, provider: "p2", providerMatchId: "2", kickoffAt: "2026-12-10T19:01:00Z" }).reason).toBe("kickoff_mismatch");
  });
  it("detects a source event attached to two canonical IDs", () => {
    expect(findSourceIdentityCollisions([{ canonicalMatchId: "canonical-a", identity: base }, { canonicalMatchId: "canonical-b", identity: { ...base } }])).toEqual([sourceIdentityKey(base)]);
  });
  it("allows idempotent re-ingestion into the same canonical ID", () => {
    expect(findSourceIdentityCollisions([{ canonicalMatchId: "canonical-a", identity: base }, { canonicalMatchId: "canonical-a", identity: { ...base } }])).toEqual([]);
  });
});
