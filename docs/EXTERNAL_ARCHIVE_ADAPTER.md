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
