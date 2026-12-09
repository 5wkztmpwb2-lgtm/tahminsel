# Importing external CSV/JSON match archives

The Python examples supplied for Tahminsel use an `ArchiveMatch`-style record. The TypeScript adapters in this branch provide a safe bridge into the existing observation contract without replacing BSD ingestion or weakening the production source gates.

## 1. Resolve team names to stable IDs

Do not fuzzy-match team names. Build the exact normalized-name map from a trusted team catalogue:

```ts
const teamIdByNormalizedName = {
  "galatasaray": "provider-team-id-1",
  "fenerbahçe": "provider-team-id-2",
};
```

## 2. Normalize legacy ArchiveMatch rows

```ts
import {
  normalizeLegacyArchiveMatches,
  mapImportedArchiveToObservations,
} from "../src/domain/bets/index.js";

const normalized = normalizeLegacyArchiveMatches(archiveRows, {
  sourceId: "my-csv-archive",
  teamIdByNormalizedName,
});

const projected = mapImportedArchiveToObservations(normalized.records);
```

The legacy adapter understands the supplied field names (`home_team`, `away_team`, `home_goals`, `away_goals`, `ht_home_goals`, `ht_away_goals`, `match_date`) and common aggregate stat keys such as `korner.total`, `sut.total`, and `faul.total`.

Aggregate statistics remain match-level observations. They are never copied onto both teams. An aggregate `kart.total` is not split into yellow and red cards because that would invent settlement data.

## 3. Authority and production restrictions

Every imported observation is marked `authority: "secondary"`. A CSV/JSON format, a supplied source name, or a team-name match is not proof of official data authority. Missing statistics remain absent, invalid values are reported, duplicate event identities are rejected, and inconsistent half-time scores are not projected.

The two production specialist bots continue to require official, complete, provenance-backed observations. These imported records are available for archive QA, offline research, and format migration only; they do not unlock production predictions or coupons.

## 4. Nesine feeds

Do not copy the example's recursive JSON guessing directly into production. The existing raw bookmaker capture boundary requires exact labels, response hash, fetch time, payload version, and source identity. Generic/aggregator-normalized labels remain quarantined until an operator-native adapter and exact official mappings have been independently verified.


## 5. Provider identity pairing and versioned persistence

The external-source adapters return normalized records and source identities as
separate arrays. Pair them with pairExternalArchiveRecords before writing. Optional
goal-timing rows are namespaced by both sourceId and sourceEventId, so an identical
bare event ID from another provider cannot inherit the wrong goal-minute list. The
pairer matches only provider name/source namespace, provider ID kind and exact
source event ID. It does not use array position, team names, score, date or kickoff
similarity. Missing or ambiguous identities are rejected.

Persist paired items with createPostgresExternalArchivePersistence and an injected
PostgreSQL executor. Identity creation/update goes through the collision-aware
upsert_tahminsel_source_match_identity database function; manual linking is a
separate verify_tahminsel_source_match_identity operation with explicit review
proof. This path writes to tahminsel_source_match_identities and
 tahminsel_external_archive_records; it does not call BSD endpoints or write to the
BSD archive tables. Source IDs remain in their own namespace. No canonical match
UUID is created or assigned by this importer. Cross-source matches remain
unmatched until a separate explicit review verifies them. Reused provider IDs with
conflicting competition/season/team/kickoff metadata are quarantined by the
upsert, not silently overwritten.

Each source release/snapshot is stored as a versioned archive record. Imported
observations remain secondary; missing statistics remain absent. Football Charts
goal timing is stored separately from the authoritative half-time score, and a
corrupt goal-minute list does not invalidate an otherwise valid FT/HT result.
The persistence executor is supplied by the caller; this module does not read
credentials or connect to a database on its own.
