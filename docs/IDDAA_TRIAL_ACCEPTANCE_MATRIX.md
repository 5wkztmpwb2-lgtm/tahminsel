# Tahminsel — İddaa Trial Acceptance Matrix

Checked: 2026-12-04
Target branch: `v2-clean-start`
Status: **pre-integration checklist; no live Iddaa payload has been verified**

## Purpose

This matrix separates three different facts that must never be conflated:

1. A market exists in Tahminsel's canonical catalogue.
2. Odds-API.io lists a normalized market in its global football catalogue or advertises it on the Iddaa page.
3. A real Iddaa fixture response actually contains that market and its complete selections/lines.

Only item 3, supported by a captured response and provider rights confirmation, can unlock an Iddaa-specific mapping. A global catalogue match is not proof of Iddaa availability.

## Required sample payload fields

Every trial response must preserve or unambiguously expose:

- Provider bookmaker key and stable bookmaker ID (`Iddaa` identity must be explicit).
- Stable event ID, home/away team IDs and names, competition ID/name, kickoff timestamp and event status.
- Provider market key/ID, normalized market name, period/segment, market shape and line/handicap value where applicable.
- Every selection/outcome key/ID, exact returned label, price, and any participant/team association.
- Fetch timestamp, provider update timestamp (if supplied), prematch/live flag, suspended/removed state (if supplied).
- Exact response bytes for SHA-256 capture, sanitized HTTPS source reference, request/response provenance, and documented API version.

Do not store API keys, authorization headers, signed query strings or other credentials in source references, fixtures, logs or Git.

## Market acceptance matrix

| Tahminsel market/family | Public Iddaa page / global catalogue indication | Trial payload check | Current status |
|---|---|---|---|
| Maç sonucu 1/X/2 | Iddaa page advertises moneyline; global catalogue has `ML` | Confirm three outcomes, draw label and bookmaker attribution | Pending sample |
| Çifte şans | Global catalogue has `Double Chance`; Iddaa-specific availability not established | Confirm all outcomes and labels | Pending sample |
| Toplam gol Alt/Üst | Iddaa page advertises totals; global catalogue has totals/line shapes | Capture actual lines, over/under labels and European-line values | Pending sample |
| KG Var/Yok | Global catalogue has BTTS; Iddaa-specific response required | Confirm yes/no outcomes | Pending sample |
| İlk yarı sonucu | Iddaa page lists halftime markets; global catalogue has `ML HT` | Confirm 1/X/2 and first-half period | Pending sample |
| İlk yarı KG | Iddaa page lists halftime BTTS; global catalogue has `Both Teams To Score HT` | Confirm binary outcomes and first-half scope | Pending sample |
| İlk yarı gol Alt/Üst | Iddaa page lists halftime totals; global catalogue has `Totals HT` | Capture lines and exact period | Pending sample |
| İlk Yarı / Maç Sonucu (HFT) | Iddaa page advertises halftime markets; global catalogue has `Half Time / Full Time` | Require all nine combinations; verify order, draw notation and exact labels | Critical — pending sample |
| İlk yarı sonucu + ilk yarı KG (six-way) | No dedicated combined market identified in global catalogue | Require one actual six-selection joint market; do not synthesize from separate prices | Not evidenced |
| İlk yarı/ikinci yarı KG four-way | No dedicated combined market identified | Require one actual four-selection joint market | Not evidenced |
| Korner toplamı | Iddaa page/global catalogue indicate corner totals | Distinguish match vs first-half, totals vs spread, and lines | Pending sample |
| Kart toplamı | Global catalogue has bookings markets; dedicated Iddaa availability unclear | Confirm count vs points and yellow/red weighting; never infer card points | Pending sample |
| Ofsayt | Global catalogue has total/team offsides | Confirm actual Iddaa fixture availability and period | Pending sample |
| Şut / isabetli şut | Global catalogue has total/team/player shot families | Confirm definition, team/player scope and period | Pending sample |
| Faul | Global catalogue has total/team/player foul families | Confirm committed vs won, scope and period | Pending sample |
| Kaleci kurtarışı | Global catalogue has goalkeeper-save markets | Confirm team/player scope and period | Pending sample |
| Oyuncu marketleri | Global catalogue advertises player props | Confirm football + Iddaa availability, player identity, participation and settlement rules | Pending sample |
| Taç atışı | Not found in the published global football catalogue | Only accept if a real response includes it | Not evidenced |

## Mandatory validation rules

### Identity and attribution

- Reject the sample if bookmaker identity is absent, ambiguous, or merely inferred from the page title.
- Reject event matching based only on team-name text when stable event IDs are available.
- Keep the provider's normalized market key separate from any upstream/native operator ID. Never label a normalized provider key as an Iddaa-native ID without written evidence.

### Meaning and selections

- HFT must contain exactly nine independently identified selections. Confirm each is first-half result × full-time result, not first-half result × second-half result.
- First-half result + first-half BTTS must be a separate six-way market. Do not reconstruct joint prices from two independent markets.
- First-half/second-half BTTS must be a separate four-way joint market if offered. Do not reconstruct joint prices from two independent markets.
- `0` and `X` may be normalized only within a verified result market. Preserve the raw label and operator scope.
- Distinguish match total, first-half total, second-half total, team total, player total, corners, bookings and card points.
- Keep line value, side (`over`/`under`), handicap sign and period as separate typed fields. Never convert Asian quarter lines into European lines.
- If selection labels are incomplete, duplicated, contradictory or unexpected, quarantine the whole market rather than guessing.

### Price and lifecycle

- Validate decimal-odds format, positive finite price, line pairing and duplicate selections.
- Test whether a market can be suspended, removed, reopened or repriced. If the provider does not expose lifecycle state, document this as a hard limitation.
- Capture two or more snapshots of the same event to test update timestamps and price changes.
- Do not use prematch prices as live prices. The Iddaa page has inconsistent general live claims; treat Iddaa as prematch-only unless a real live Iddaa payload and written provider confirmation are obtained.

### Provenance, security and licensing

- Hash the exact raw response bytes with SHA-256 before parsing.
- Store a sanitized HTTPS source URL without credentials, query string or fragment.
- Retain provider name, API version, retrieval time, event identity and parser version with each snapshot.
- Obtain written confirmation of storage, historical retention, display, redistribution and commercial analysis rights before production use.
- Never commit API keys or private payloads containing secrets to GitHub. Keep credentials in approved secret storage and test only through a secure server-side environment.

## Go / no-go gates

| Gate | Pass condition | If failed |
|---|---|---|
| G1 — Access | Trial key or provider-supplied sample is legitimately obtained | No integration |
| G2 — Identity | Iddaa bookmaker and Turkish event are explicit | Reject sample |
| G3 — Raw structure | Exact market/selection IDs and labels are preserved, or provider clearly documents their absence | Keep provider normalized data isolated; no raw-feed mapping |
| G4 — Semantics | Required market shape, period, selections and settlement meaning are verified | Quarantine market |
| G5 — Provenance | Timestamp, exact-body hash and sanitized source reference pass | Reject capture |
| G6 — Lifecycle | Update/suspension limitations are understood and acceptable for intended use | Prematch research only or reject |
| G7 — Rights | Written storage/display/analysis rights confirmed | No production use |
| G8 — Tests | Parser fixtures and negative/quarantine tests pass | No enablement |

## First trial scope

Keep the first trial narrow. Start with one Turkish fixture and these markets, if actually returned:

1. Match result (1/X/2).
2. Full-time goals totals (at least one European line).
3. Both teams to score.
4. First-half result.
5. HFT (only if all nine selections are present).
6. First-half corners (only if explicitly returned).

Do not begin with cards, player props or statistical settlement markets. Add them only after their market definitions and source coverage are independently confirmed.

## Current decision

**NO-GO for production integration.** Odds-API.io remains an Iddaa pre-match trial candidate. No API key has been added, no real Iddaa event payload has been captured, and no market mapping has been promoted to verified. The next evidence required is a genuine Turkish fixture response or a provider-issued sample meeting the fields above.

## References

- Odds-API.io Iddaa page: https://odds-api.io/sportsbooks/iddaa
- Odds-API.io football market catalogue: https://odds-api.io/markets/football
- Odds-API.io API documentation: https://docs.odds-api.io/
- Tahminsel canonical catalogue: `src/domain/bets/catalog.ts`
- Tahminsel exact mapping and raw capture boundary: `src/domain/bets/mapping-registry.ts`, `src/domain/bets/bookmaker-feed-capture.ts`, `src/domain/bets/raw-bookmaker-response-adapter.ts`
