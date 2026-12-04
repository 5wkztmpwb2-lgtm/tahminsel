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

## Access path and no-key preflight

The provider documents these public catalogue endpoints as requiring no API key:

- `GET https://api.odds-api.io/v3/sports`
- `GET https://api.odds-api.io/v3/bookmakers`
- `GET https://api.odds-api.io/v3/markets?sport=football`

These endpoints can establish the current global sport, bookmaker and normalized-market dictionaries. They **cannot** provide a Turkish fixture's Iddaa odds payload, prove event-level Iddaa coverage, or verify upstream Iddaa-native market/selection IDs.

The documented event and odds workflow requires an API key. Provider documentation currently says new free API-key signups are paused; existing free keys remain subject to the published quota, and paid plans start at GBP 49/month. Do not assume Tahminsel has a key, trial entitlement or an active subscription.

**Current access decision:** perform only public, no-key catalogue checks until an authorized key or provider-issued sample is supplied. Do not purchase a plan or create an account on the user's behalf. Before any paid trial, ask the provider to confirm in writing:
1. Iddaa is included as a selectable bookmaker on the proposed plan.
2. A Turkish fixture can be queried and the returned bookmaker key is exactly Iddaa.
3. Whether raw upstream market and selection IDs/labels are returned, rather than only normalized aggregator labels.
4. Which of the six first-trial markets are actually available for Iddaa.
5. Whether HFT returns all nine selections, and whether any first-half-result-plus-BTTS joint market exists.
6. Whether the feed is pre-match only; do not rely on general live API claims for Iddaa.
7. Rights for storing raw responses, historical retention, display and analysis.
8. Trial duration, request quota, cancellation and total cost including any streaming add-on.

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
| İlk yarı doğru skor | Global catalogue has `Correct Score HT`; Iddaa-specific availability not established | Capture all labels and confirm settlement scope | Pending sample |
| İlk yarı korner | Iddaa page/global catalogue indicate corner totals | Distinguish match vs first-half, totals vs spread, and any three-way whole-line semantics | Pending sample |
| Maç korner | Global catalogue has `Corners Totals`, `Corners`, `Corners Spread` | Keep each market type and line semantics separate | Pending sample |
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
- Odds-API.io public API quickstart (public sports endpoint; authenticated events/odds workflow): https://feedback.odds-api.io/en/help/articles/1173410-quick-start-guide-get-up-and-running-in-5-minutes
- Odds-API.io API documentation: https://docs.odds-api.io/
- Tahminsel canonical catalogue: `src/domain/bets/catalog.ts`
- Tahminsel exact mapping and raw capture boundary: `src/domain/bets/mapping-registry.ts`, `src/domain/bets/bookmaker-feed-capture.ts`, `src/domain/bets/raw-bookmaker-response-adapter.ts`


## Provider request template

Send to: `hello@odds-api.io`  
Subject: `Iddaa Turkey coverage — technical trial and sample payload request`

> Hello Odds-API.io team,
>
> We are evaluating Odds-API.io for a football analytics application and would like to run a limited technical trial focused specifically on the Iddaa bookmaker.
>
> Before subscribing, could you please confirm the following in writing?
>
> 1. Is Iddaa currently selectable and available for Turkish domestic fixtures on the Solo plan? Please identify the exact bookmaker slug/key returned by the API.
> 2. Can you provide a recent or upcoming Turkish fixture sample response from `GET /v3/odds` for Iddaa, with private credentials and any sensitive information removed?
> 3. Does the response include Iddaa's original/native event, market and outcome IDs and exact source labels, or only Odds-API.io normalized market names and outcomes? If native IDs are available, please show them in the sample.
> 4. For Iddaa specifically, which of these markets are currently returned: 1X2, full-time totals, BTTS, first-half 1X2, first-half BTTS, HFT, and first-half corners?
> 5. For HFT, can you confirm whether all nine half-time/full-time combinations are returned as distinct selections? Please include their exact labels in the sample.
> 6. Is there a dedicated six-outcome joint market for first-half result plus first-half BTTS (1/X/2 × Yes/No), or are those only separate markets?
> 7. Is Iddaa coverage pre-match only? Your public page appears to contain conflicting live-coverage statements; please confirm the current Iddaa-specific status.
> 8. Which event/market lifecycle fields are supplied (suspended, removed, active, updated timestamp), and how are price changes and market removals represented?
> 9. What are the permitted rights and restrictions for retaining raw API responses, historical archiving, displaying odds, and using the data for analytics?
> 10. Can you offer a short trial or sample access before a paid subscription? Please confirm the total price, bookmaker slots, quotas, and cancellation terms.
>
> Our integration requires exact market meaning and source provenance. We will not infer missing selections or treat normalized labels as Iddaa-native identifiers.
>
> Thank you.

### Sending and approval boundary

This request is prepared for the user to review and send. It has **not** been emailed. No account has been created, no subscription purchased and no API key requested or stored.


## Additional API documentation check — 2026-12-04

A further review of the current Odds-API.io v3 documentation clarifies the native-ID question:

- The public football market catalogue describes normalized market names, shapes and periods (for example `moneyline`, `line`, `yesno`, `labelled`). These are parsing metadata, not proof of an operator's original labels or IDs.
- The `/v3/mappings` endpoint is documented as a native-ID mapping service and is plan-gated. The published examples and field descriptions specifically explain native IDs for Polymarket and Kalshi. They do not establish that Iddaa's original market/outcome IDs are available.
- The mappings schema carries the Odds-API.io market name, label/side and optional `marketId`/`outcomeId`; it must not be treated as Iddaa-native evidence unless the provider supplies an Iddaa-specific response and confirms the meaning of those fields.
- The generic `/v3/odds` workflow shows normalized market names and normalized outcomes (such as `home`, `draw`, `away`). A bookmaker key of `Iddaa` proves attribution in the aggregator response, but not the origin of the displayed market vocabulary.

**Decision unchanged:** keep Odds-API.io as an unapproved Iddaa pre-match trial candidate. Do not promote normalized labels or mapping fields into Tahminsel's verified Iddaa source registry until an actual Turkish Iddaa fixture response, with field-level provenance and provider confirmation, is examined.

Documentation checked:
- https://odds-api.io/sports-data-api
- https://docs.odds-api.io/
- https://apis.io/apis/odds-api-io/odds-api-io-mappings-api/
- https://apis.io/schemas/odds-api-io/odds-api-io-controllers-markets-response/
