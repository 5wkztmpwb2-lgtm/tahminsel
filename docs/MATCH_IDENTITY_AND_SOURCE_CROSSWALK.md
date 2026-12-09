# Tahminsel canonical match identity and source crosswalk

## Non-negotiable identity rule

Tahminsel owns its own UUID (match_uuid). A provider fixture/event ID is an
external identifier only. Never copy a provider ID into Tahminsel's canonical ID.

External identity is namespaced by provider name, provider scope
(competition/season or the source's documented ID scope), ID kind (provider-issued
or derived), and source match ID. Derived date/team row keys can never collide with
an upstream provider-issued ID.
This prevents collisions where providers publish the same numeric ID or a
provider reuses an ID in another competition/season.

## Cross-provider matching

Cross-provider comparison is candidate generation, not automatic linking.
A review candidate requires exact agreement on:
1. Tahminsel competition key
2. season key
3. resolved home team ID
4. resolved away team ID (home/away order is significant)
5. exact kickoff timestamp normalized to UTC

Date-only CSV rows, unknown kickoff precision, fuzzy team names, missing team
IDs, reversed home/away order, or any disagreement are not auto-linked. They
remain unmatched or quarantined. Even a complete fingerprint match is only a
review candidate and requires explicit evidence and approval before verification.

## Different real matches must remain different

- Do not merge a league fixture and a cup fixture because the teams are the same.
- Do not merge first and second legs.
- Do not merge postponed/replayed matches based on team names or approximate dates.
- Do not assume a provider numeric ID is globally unique without its documented scope.
- A rescheduled fixture keeps its canonical identity only when a provider stable
  event identity and change history establish continuity; otherwise review.

## Sources currently considered

| Source | ID treatment | Initial use |
|---|---|---|
| Nesine | provider-scoped event ID | Preserve exact source ID |
| 11footy dataset | global match_id, source scope global; release build stored as provenance | Stable across split files/releases per VDF 1; historical import candidate |
| World Football Database | match_id scoped to immutable release + competition_id | Exact competition/season/team-name maps; date-only scores/HT only; CC0 upstream provenance required; CC BY 4.0 attribution |
| OpenLigaDB | matchID scoped by league shortcut + season | Exact teamId mapping; UTC kickoff and explicit FT/HT resultType IDs; ODbL 1.0 attribution/share-alike review |
| football-data.org | match ID plus competition/season scope | Fixture cross-check |
| API-Football | fixture ID plus provider scope | Optional licensed provider; separate quota |
| Sportmonks | fixture ID plus provider scope | Optional paid provider; separate quota |
| StatsBomb Open Data | match_id plus competition/season | Selected competition research |
| Open-Matchday CSV | no guaranteed universal event ID | Derived row key; exact team mappings; never auto-link |\n| Football-Data.co.uk CSV | no guaranteed universal event ID | Historical results/statistics; derived row key only; never auto-link |
| World Football Database open subset | release + competition_id scoped match_id | Exact team-name mapping, row-level CC0 provenance, date-only; never auto-link |
| Football Charts open snapshot | release-scoped derived row key (no match ID in CSV) | Exact league/team mapping; minute/date kickoff only; goal timing validated separately |

These are integration candidates, not confirmation that data has been downloaded,
licensed for production use, or mapped. Football API (footballapi.org) documents
permanent match IDs, but its complimentary key is limited to the current Premier
League and 50 calls/day; it is a separate optional source, not silently enabled.

## Database controls

Migration 20261209210000_tahminsel_canonical_match_identity.sql creates:
- tahminsel_canonical_matches: Tahminsel-owned canonical UUID records.
- tahminsel_source_match_identities: provider-scoped external IDs and review state.
- A unique provider + provider scope + ID kind + source ID index.
- A verified-link constraint requiring a canonical match UUID.
- Service-role-only access; no client access policies.

There is intentionally no unique constraint on team/date fingerprint: two genuine
fixtures can share those fields, and similarity must not silently collapse them.

## Operational gate

Do not populate verified cross-provider links until provider fields, team mapping,
competition mapping, kickoff precision, source rights, and evidence are reviewed.
Do not call BSD APIs or consume BSD quota as part of this work.

## Persistence and manual verification

Migration 20261209220000_tahminsel_source_identity_persistence.sql adds two
service-role-only functions. upsert_tahminsel_source_match_identity is idempotent
on provider + scope + ID kind + source ID. It enriches missing metadata but never
auto-links to a canonical UUID. If the same namespaced ID arrives with conflicting
competition, season, ordered teams, provider IDs or kickoff, it marks the record
quarantined, clears any previous canonical link, and retains the conflicting input
as evidence instead of overwriting the original identity.

verify_tahminsel_source_match_identity is the only supported link operation. It
requires a canonical match explicitly marked confirmed, exact competition/season/
ordered-team agreement, compatible kickoff precision, and non-empty human review
evidence. Date-only/unknown kickoff links additionally require an explicit
`manual_override: true` review marker. Quarantined identities cannot be linked. The TypeScript persistence
adapter calls these functions through a caller-supplied SQL executor; it does not
read credentials, connect to a database, fetch source data or run migrations.


## 11footy VDF 1 specifics

The published VDF 1 contract documents match_id as a dataset-owned integer that is
unique per table and stable between releases; match IDs are global across the split
competition files. Import either the combined 11footy file or split competition
files, never both, because the same matches would be present twice. Use
provider=11footy, provider_scope=global, provider_match_id=matches.match_id;
store format_version.built_at as sourceVersion/evidence, not as part of the ID.

The source documents kickoff_precision values minute and date. Neither is treated
as exact by the cross-provider matcher; a date or minute timestamp cannot silently
link an event to a different provider. Only rows with status=played and final scores
are imported by the adapter. For league stats, report is preferred; cups/nations use
feed. Feed stub rows with both teams' corners and fouls equal to zero have those
fields omitted, while card fields remain available.

The dataset is CC BY-NC 4.0 and requires attribution to 11footy. It is non-commercial
only. Its public format documentation does not identify every upstream match-data
provider, so imported records remain secondary and require independent validation.

## World Football Database open subset

The v1.0.0 public subset contains 114,654 completed results across 57 competitions
(1888-89 to 2025-26). It is CC BY 4.0 and its documented scope includes only rows
whose upstream source is public-domain CC0 1.0. The importer therefore requires
non-empty upstream source and HTTPS URL fields and a CC0 1.0 licence on every row;
non-CC0 or missing provenance rows are rejected. The original source names, URLs,
licences and notes are retained in evidence.

The dataset schema documents match_id as unique per table, not as a global ID
across all competition tables, and does not promise cross-release stability. This
adapter therefore scopes it by both immutable release and competition_id. The
release-qualified competition scope is retained on the archive record, so identical
IDs in different competitions or later releases cannot be confused. Dates are date-only and cannot cross-link to another provider. This
subset has no match statistics or odds, and its selected competition coverage is
not a substitute for full Süper Lig, Belgium or all top-flight coverage.
Credit: Matt Crawford, World Football Database; DOI 10.5281/zenodo.24420784.


## Football Charts open results and goal-timing snapshot

The pinned public snapshot (Zenodo DOI 10.5281/zenodo.22295583; CC BY 4.0) contains
77,067 completed matches from 92 leagues in 42 countries, covering the three most
recent completed seasons in the September 2026 snapshot. It includes FT/HT scores
and goal minutes, but no odds, xG, lineups, player data or match statistics. The
CSV schema has no universal match ID, so the adapter creates a derived row key
scoped to the immutable release and marks provider_match_id_kind=derived. It is
never confused with a provider-issued ID and never auto-linked to another source.

League codes, season labels and exact source team names must be mapped explicitly.
The published time is UTC where known but only minute precision is available; it is
not accepted as exact cross-source identity proof. Missing time remains date-only.
HT score is authoritative for half assignment: a goal at minute 47 may be first-half
stoppage time, so goal minutes are never split at minute 45. Goal-time lists are
accepted only when their count agrees with the FT score; corrupt timing rows do not
invalidate an otherwise valid result. Credit football-charts.com and the dataset DOI.
The open snapshot is a historical supplement, not a live feed or an odds source.


## OpenLigaDB and Nesine provider identities

OpenLigaDB matchID is stored as a provider-issued ID scoped by leagueShortcut and
leagueSeason; the adapter requires exact source teamId mappings, a completed match,
an explicit full-time resultTypeID and a valid matchDateTimeUTC. It ignores
unfinished fixtures rather than creating 0-0 records. OpenLigaDB data is community
entered, has no editorial review, and can contain gaps or errors. Its data licence
is ODbL 1.0: credit OpenLigaDB; if a modified database is publicly redistributed,
share-alike applies. API access is separate from data licensing. Cache responses,
use getlastchangedate for change detection, and keep retrieval modest; the adapter
itself performs no HTTP requests.

Nesine eventCode is treated as a provider-issued ID only after the event code,
competition, teams, explicit mappings and source-provided UTC kickoff are validated.
The local display time is retained as evidence but never converted into UTC by the
adapter. The fixture-reference helper builds a public link; it is not an automated
scraper, odds API or permission to bulk-extract page data.

## 11footy source licence and coverage

The 11footy dataset is CC BY-NC 4.0: use only in non-commercial personal work and
retain attribution. Its VDF 1 contract documents a global match_id stable across
releases and split competition files; source IDs are stored with provider scope
 global and release build metadata separately. The importer reads only status=played
rows, requires exact source team ID, competition and season mappings, and preserves
minute/date kickoff precision as non-exact. The dataset has uneven stats coverage;
missing fields stay absent. Its upstream provider lineage is not fully enumerated
in the published schema, so it remains secondary evidence.

## StatsBomb Open Data

StatsBomb publishes selected competition/season match metadata and event files with
provider match_id values, competition IDs, season IDs and team IDs. The importer
accepts only pinned JSON snapshots and exact curator mappings. Its source identity
scope is competition_id:season_id and the immutable Git commit is stored separately
as sourceVersion. The published match kick_off value does not establish a timezone;
the adapter therefore records date-only precision and retains the original local
kick-off string as evidence. It does not guess UTC or cross-link to another source.
The open-data terms require attribution to StatsBomb (and use of its logo when
publishing derived research); verify the current terms before distributing results.
The dataset covers selected competitions only and is not a global fixtures feed.


## Canonical fixture creation

Tahminsel's canonical UUID is seeded only from a persisted Nesine provider-issued
event identity after exact competition, season, ordered team IDs and a source-
provided UTC kickoff have been mapped. The guarded database function also requires
the matching public Nesine fixture URL and observation date. It creates one confirmed
canonical fixture and binds that Nesine identity to it; repeat calls are idempotent.

No 11footy, WFD, OpenLigaDB, Football Charts, Open-Matchday or date/team composite
key can create a canonical UUID. Those sources are stored as unmatched secondary
identities. Linking them to an existing canonical fixture requires the separate
manual verification function, which checks exact competition/season/ordered teams
and exact/minute kickoff; date-only sources require explicit manual-override review
evidence. Quarantined identities cannot be verified until resolved.

## football-data.org v4

The API exposes a provider match ID, competition ID, season ID, home/away team IDs,
UTC kickoff and full-time/half-time score objects. The importer accepts only
FINISHED/AET/PEN records with an explicit full-time score and exact curator maps.
Identity scope is competition ID + season ID; UTC kickoff can create a cross-source
review candidate when all other identity fields agree, but never an automatic link.
Use the API's documented authentication and throttling; do not enumerate IDs or
poll aggressively. Free-tier competition/history access is plan-limited, so this
is a supplementary source, not assumed full-league coverage.
