# Canonical Match Identity Guard

## Purpose

External providers must never share raw match IDs. The canonical match UUID is Tahminsel's internal identity; each source match ID is stored as a separate provider mapping.

## Resolver contract

`scripts/lib/canonical-match-identity.js` provides a pure resolver with three outcomes:

- `matched`: one existing canonical match was identified through a validated provider-ID mapping or strict fixture fingerprint.
- `created`: a new canonical UUID was assigned only when the caller explicitly passes `allowCreate: true`.
- `quarantined`: identity fields are incomplete, no confident match exists, multiple candidates exist, or a provider mapping conflicts with fixture facts.

## Matching requirements

The fixture fingerprint requires all of:

1. Canonical competition identity (or a normalized competition name).
2. Season.
3. Home team and away team in the same orientation.
4. A valid kickoff timestamp within five minutes of the canonical fixture.

Team names are normalized for accents and punctuation. Provider-specific team IDs are not compared across providers. They must first be resolved to a canonical team ID by a separate verified team mapping.

## Provider ID namespace

A provider match ID is keyed as `normalized-provider:provider-match-id`. Thus the same raw ID from ESPN and Maçkolik can never collide.

An existing provider-ID mapping is not blindly trusted: its target fixture is rechecked against competition, season, home/away teams and kickoff. A mismatch is quarantined as `provider_id_mapping_conflict`.

## Ingestion safeguards

- Enrichment sources must call the resolver with `allowCreate: false`.
- Creation requires both `allowCreate: true` and an explicit `authoritativeProviders` allowlist containing the incoming provider. `allowCreate` alone is insufficient.
- Ambiguous and unmatched enrichment records stay out of the prediction pool.
- Observation idempotency keys include canonical match UUID, provider, provider entity ID, field, period and participant.
- Legacy fixture/archive deduplication now namespaces raw IDs by their explicit provider; records without a provider are not deduplicated by raw ID. The legacy fixture fallback was reduced from four hours to five minutes and rejects known season conflicts. A Maçkolik provider-ID match is rechecked against fixture facts before latest/archive records are merged; conflicts are quarantined and counted in source health.
- The resolver is intentionally not wired into production ingestion yet. Integration requires repository-level tests against current provider payloads and migration/backfill review.

## Tests

`tests/canonical-match-identity.test.js` covers provider namespace isolation, normalized names, competition/season mismatch, kickoff tolerance, reversed teams, ambiguous matches, provider mapping validation, allowlisted creation and observation idempotency. `tests/provider-scoped-legacy-dedupe.test.js` covers cross-provider raw-ID collisions, same-provider deduplication, the tightened legacy fixture fallback and Maçkolik provider-ID conflicts. A dedicated GitHub Actions workflow runs both test files.
