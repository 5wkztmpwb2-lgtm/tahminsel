# Tahminsel — Odds Provider Evaluation

Checked: 2026-12-04
Target branch: `v2-clean-start`

## Decision

**No external provider is approved yet as the production source for operator-specific Turkish bookmaker odds.**

The first release of the Bahis Anlamlandırma Motoru must not infer that an odds aggregator's market dictionary is the same thing as Nesine, İddaa, Bilyoner, Oley or Misli's original feed labels. A provider is eligible for production mapping only after we capture an actual response and verify bookmaker identity, event identity, raw market ID/name, raw selection ID/name, timestamp and payload provenance.

BSD remains useful for supported match analytics, historical event data and consensus odds. It is not evidence for operator-specific raw market mappings or HT/FT coverage; see `BETTING_SEMANTICS_RESEARCH.md`.

## Candidate assessment

| Provider | Verified public capability | Gap against Tahminsel requirements | Current decision |
|---|---|---|---|
| Euro365 Sports Odds API | REST + WebSocket; live and pre-match events; market/outcome dictionary; soccer market IDs include 1X2, BTTS, 1st-half 1X2, correct score and HT/FT-style market IDs; free sandbox key documented | Public docs do not establish that prices are attributable to Nesine/İddaa/Bilyoner/Oley/Misli or that original Turkish operator raw IDs/labels are preserved. Its current V1 settlement docs say HT/FT and stat-driven markets remain pending until later enrichment. | **Sandbox evaluation candidate only.** Do not authorize production mappings before vendor answers and raw payload capture. |
| iSports API — Football Odds Pro | Documents 18-agency odds, 200+ bookmaker 1X2 odds, HT/FT and correct-score endpoints, and historical odds changes. | The published 18-agency list names international books (e.g. Bet365, Bwin, 1xBet) and does not establish Turkish operator coverage. Odds Pro is listed at USD 599/month. Some odds use Hong Kong format; conversion and line policy must be verified. | **Not approved as Turkish primary source.** Could be reconsidered only if vendor confirms the exact Turkish brands and raw labels in writing. |
| API-Football / API-Sports | Prematch bookmaker/bet catalogues and odds; live odds endpoint; documented bookmaker and bet IDs. | Prematch odds are documented as retained for 7 days and updated every 3 hours; live odds disappear after matches and no history is stored in that endpoint. Public docs do not establish the required Turkish operators or full HT/FT/stat/player market coverage. | **Possible fixture/limited odds fallback, not primary feed.** |
| Oranigo / public comparison pages | Publicly describes comparison of İddaa, Oley, Nesine, Bilyoner and Misli for 1X2, selected totals and BTTS. | Public methodology says updates occur every two hours; it is not a documented licensed API contract and does not expose the full market depth or raw feed payload needed for mapping validation. | **Research lead only; not an integration source.** |
| TXODDS | Public legacy documentation describes a separate HT/FT match-odds feed. | Public document is old and does not prove current coverage, Turkish operator access, contract terms or raw source-label preservation. | **Enterprise enquiry only.** |

## Non-negotiable vendor questions

Before paying for a plan or writing a provider adapter, obtain written answers and a sample payload for:

1. Do you cover the Turkish brands **Nesine, İddaa, Bilyoner, Oley and Misli** individually? Return exact bookmaker names/IDs and current coverage by league.
2. Are prices bookmaker-specific, consensus/aggregated, or sourced from another book? Can each price be attributed to its original bookmaker?
3. Does the raw response preserve the upstream market ID/name and selection ID/name, or does the provider normalize/translate them?
4. Supply real examples for: 1X2, first-half result, BTTS, first-half-and-BTTS, HT/FT nine-way, correct score, corners, cards, shots, fouls, offsides, throw-ins and player markets.
5. Are opening/current/closing odds and timestamped price changes retained? For how long? Are suspended, removed, settled and void states explicit?
6. What are the Turkish league/fixture coverage, polling limits, update latency, historical backfill limits, SLA, data redistribution rights and total monthly cost?
7. Can a sandbox or trial key return a real Turkish match payload without exposing credentials in client code?

## Acceptance gate for a provider adapter

A provider is not considered integrated merely because an HTTP request succeeds. The adapter must pass all of these gates:

- Exact bookmaker identity is present and stable.
- Raw event, market and selection identifiers/names are preserved.
- Each raw response has a capture timestamp, sanitized HTTPS source reference and SHA-256 payload hash.
- Unknown or changed market labels are quarantined; no fuzzy aliasing or cross-bookmaker mapping.
- Sample payloads cover the agreed markets and Turkish competitions.
- Odds format, line format, suspension state and update semantics are explicitly decoded and tested.
- API quota, retry, outage and historical-archive behaviour are tested.
- Contract/licence permits the intended storage, analysis and display use.

## Implementation order

1. Keep the provider-neutral raw-response capture adapter and exact-match mapping registry as the ingestion boundary.
2. Obtain one genuine Turkish bookmaker payload from a provider or a licensed partner.
3. Validate the payload and map one market end-to-end (start with 1X2 or a simple goal market); keep all unverified markets quarantined.
4. Only after the source contract and sample pass, implement the provider-specific parser and integration tests.
5. Expand market-by-market; do not enable predictions for a market until its meaning and source mapping are verified.

## Sources

- Euro365 API docs: https://api.euro365.bet/docs/ — event/odds endpoints, market dictionary, sandbox and WebSocket documentation. The docs list HT/FT-style market IDs but state that HT/FT settlement remains pending in V1.
- iSports API Football Odds Pro: https://www.isportsapi.com/en/products/detail/football-api-product-54.html — product scope, published agency list, historical odds and listed price.
- iSports API European Odds documentation: https://www.isportsapi.com/docs.html?id=44 — 200+ bookmaker 1X2 endpoint and bookmaker-specific company IDs.
- API-Football documentation: https://www.api-football.com/documentation-v3 — bookmaker/bet catalogues and prematch/live odds retention/update notes.
- Oranigo methodology: https://orandata.com/nasil-calisir — public description of five Turkish brands and limited market/update coverage.
- TXODDS legacy feed guide: https://www.txodds.com/docs/TXODDS_TXAPI_Market_Odds_Feed_User_Guide.pdf — historical HT/FT feed reference; current availability must be reconfirmed.

## Status

Research shortlist created. **No provider key was added, no provider credentials were requested, and no production provider integration was claimed.**


## Additional candidate check — Odds-API.io (2026-12-04)

The provider's public bookmaker directory currently lists **Iddaa** as an exact bookmaker key and has a dedicated Iddaa landing page. That page advertises pre-match/live prices and moneyline, spreads, totals, team totals and halftime markets, but it explicitly says the service is **not affiliated with Iddaa** and aggregates publicly displayed odds. Its sample payload demonstrates bookmaker attribution under the `Iddaa` key, but it does not establish original raw upstream market IDs/selection IDs or all required market coverage.

A search of the provider's public all-bookmakers directory found no exact entries for **Nesine, Bilyoner, Misli or Oley** at the time checked. Therefore:
- Odds-API.io is a **specific Iddaa-only trial candidate**, not a five-operator solution.
- Do not map its normalized market names directly into the production registry.
- Before trial integration, request a real Turkish fixture payload including HFT, first-half markets, goals, corners/cards and the exact raw bookmaker/market/outcome identifiers. Confirm commercial storage/display rights and the actual plan limits.
- Keep Nesine, Bilyoner, Misli and Oley unsupported until individually confirmed by a provider's live catalogue and sample response.

Sources:
- Provider's current bookmaker catalogue (last updated 4 Dec 2026): https://odds-api.io/sportsbooks
- Dedicated Iddaa page and sample response / non-affiliation disclosure: https://odds-api.io/sportsbooks/iddaa


## Coverage directory re-check — exact Iddaa entry confirmed (2026-12-04)

A fresh read of the provider's full current bookmaker directory (page states last updated 4 Dec 2026, 16:20 UTC) confirms an exact **`Iddaa`** entry at the I section. The same directory search returns no exact text matches for **Nesine**, **Bilyoner**, **Misli** or **Oley**. This strengthens the earlier conclusion: the service is worth a narrowly scoped Iddaa trial, but it is not a five-operator solution.

Important distinction: the Iddaa-branded landing page says the service is independent and not affiliated with Iddaa. Its page advertises moneyline, spreads, totals, team totals and halftime markets; this marketing list is not proof of HFT nine-way, first-half-and-BTTS, corner/card/player/stat market payloads or raw upstream IDs. The provider's broader API page describes native bookmaker ID mappings as a paid-plan reference feature, but we still need a real sample response to establish whether those mappings preserve the upstream identifiers required by Tahminsel.

No provider code or credentials should be added until the trial payload passes the acceptance gate above.

Sources:
- Full current bookmaker directory, exact API names and last-updated timestamp: https://odds-api.io/sportsbooks
- Iddaa-specific page, market claims and non-affiliation disclosure: https://odds-api.io/sportsbooks/iddaa
- API data scope and bookmaker-native ID mappings: https://odds-api.io/sports-data-api

## Iddaa page detail review — market and live-status caveats (2026-12-04)

A closer read of the dedicated Iddaa page gives a more specific football market list: **19 football markets** are shown, grouped as 8 main-line markets, 2 corner markets and 9 halves/period markets. The named examples include Corners Totals, Corners Totals HT, Totals HT, Both Teams To Score HT, Double Chance HT, Half Time / Full Time, Half With Most Goals, ML 2H and ML HT. The page's “+1 more” entry is not named in the visible list. **Cards are not in the published football list**; cards appear only in the page's “request more markets” form. Player props are advertised in the general coverage header, but this does not prove football player-market availability for Iddaa.

There is also an internal live-status inconsistency on the provider page: the coverage table says live football odds can be requested, while the FAQ explicitly says Iddaa is currently pre-match only and live odds are not yet available. Treat Iddaa as **pre-match only unless the provider confirms otherwise in writing and a live payload is tested**. Likewise, the page's top-level “25 markets” figure conflicts with the football-specific list of 19; use 19 as the visible football count and do not infer the other six are football markets.

The published sample JSON uses normalized market names (Moneyline, Spread, Totals) and normalized outcome fields (home, draw, away, over, under). It does not show upstream raw market/selection IDs. Thus it is useful for checking the aggregator's response shape, but it is not sufficient to verify Tahminsel's exact raw-label mapping requirement.

Updated decision: keep Odds-API.io as an **Iddaa pre-match trial candidate only**. Require a real Turkish fixture sample with exact event/bookmaker/market/outcome IDs, especially the nine-way HT/FT and first-half-plus-BTTS combinations, before writing its parser. Do not assume cards, player props or live Iddaa coverage.

Source: https://odds-api.io/sportsbooks/iddaa

## API documentation review — catalogue, IDs and plan constraints (2026-12-04)

The developer documentation exposes a public `GET /markets?sport=football` catalogue (no authentication) that returns the provider's exact normalized market names, shapes, periods and prematch/live availability. This is useful for building a read-only capability check and avoiding guessed normalized market names. It does **not** by itself expose the upstream bookmaker's original raw market/selection labels.

The documented `/mappings` endpoint is described as mapping the service's event/market/side identifiers to a bookmaker's own identifiers, but the examples and documented native identifiers are specifically for Polymarket and Kalshi. Do not assume this feature provides Iddaa-native market or outcome IDs. Require the vendor to demonstrate this for Iddaa with a real sample.

Commercial and quota constraints from the docs: new free API keys are paused; existing free keys have 100 requests/hour and 500/day; paid plans start at GBP 49/month for 2 selected bookmakers, with 5,000 requests/hour. The dedicated Iddaa page itself says live Iddaa odds are not yet available, despite broader API marketing for live odds. Keep the Iddaa candidate pre-match only until directly confirmed.

Potential next technical check (without credentials): query the public football market catalogue and compare its normalized market names/shapes against Tahminsel's canonical catalog. This is a capability inventory only, not proof of Iddaa availability or source-label mapping.

Sources:
- API docs index and endpoint/plan notes: https://docs.odds-api.io/llms.txt
- API documentation overview: https://docs.odds-api.io/
- Iddaa-specific market and live-status page: https://odds-api.io/sportsbooks/iddaa
