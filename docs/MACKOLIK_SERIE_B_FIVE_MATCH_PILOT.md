# Maçkolik × Nesine — Serie B five-match pilot

**Status:** source-contract verification pending; no live Maçkolik statistics feed is wired yet.  
**Pilot date:** 2026-12-09  
**Target competition:** Italy, Serie B, 2026/27, round 16.

## Pilot fixtures

The five fixtures are confirmed by the Lega B official calendar:

| Home | Away | Official local kickoff |
|---|---|---:|
| Hellas Verona | Avellino | 19:00 |
| Arezzo | Cesena | 20:00 |
| Catanzaro | Virtus Entella | 20:00 |
| Empoli | Südtirol | 20:00 |
| Palermo | Cremonese | 20:00 |

Official schedule: https://www.legab.it/seriebkt/calendario/2026-2027/stagione-regolare

## Intended source split

- **Maçkolik:** historical match/team performance, scores and match statistics.
- **Nesine:** the exact available market catalogue, selections, European lines and odds.
- **Tahminsel:** verified market meaning, evidence matching, specialist forecasts and central decision.

This pilot does not add another match-statistics provider.

## What has been verified about Maçkolik access

1. Maçkolik publicly displays match-statistics pages. An indexed example exposes possession, duels, passes, offsides, corners, total shots, shots on target, xG, fouls and yellow cards:
   https://www.mackolik.com/index.php/mac/be%C5%9Fikta%C5%9F-vs-%C3%A7orum-fk/istatistik/cbg0sf5891jlay0327vuheal0
2. An independent read-only integration documents Maçkolik's public fixture/result feed and match-detail lookup, but its documented tool list does not include a historical team-form or match-statistics endpoint:
   https://github.com/mohammad-abbasi-sh/mackolik-mcp
3. That integration reported HTTP 403 automated-access blocking from its own environment on 2026-11-12. This is not proof of a universal block, but it means we must not assume the feed is reliably automatable.
4. A public statistics page is evidence that the data is viewable; it is not proof of a stable, permitted, documented bulk API.
5. Search-indexed Maçkolik pages for this pilot show the last-five form view for Verona and Avellino, and a historical Benevento–Verona statistics page with possession, passes, corners, shots, shots on target, xG, fouls and cards. These are useful examples of visible page content, not a confirmed machine-readable response schema.
6. Some indexed Maçkolik pages display the pilot fixture date as 2026-12-08 at 00:00, while the official Lega B calendar lists the five pilot fixtures on 2026-12-09. Treat this as a source/date-resolution discrepancy: match identity must be joined by stable team and provider match IDs, and kickoff must be checked against the official fixture record before time-based filtering. Never trust a date-only slug or placeholder midnight time.

**Conclusion:** the existence of Maçkolik match statistics is confirmed; reliable and permitted automated retrieval of historical statistics is not yet confirmed. Do not mark any Maçkolik field mapping as verified until an actual response/schema and permitted access route are checked.

## Publicly documented statistics coverage

Further review of Maçkolik's own published materials confirms that its match-statistics UI supports time filters for **all match / first half / second half**. An official 2026 company report includes a match-statistics example with possession, xG, total shots, shots on target, off-target shots, blocked shots, woodwork, missed big chances, touches in the opposition box, corners and offsides. Maçkolik's own feature announcement also documents first-half, second-half and overall ball-in-play time. Official team/league statistics pages expose season aggregates such as shots and shots on target per match.

Sources:
- https://yatirimci.mackolik.com/wp-content/uploads/2026/05/01.01.2026-31.03.2026-Yonetim-Kurulu-Faaliyet-Raporu.pdf
- https://www.mackolik.com/diger/haber/topun-oyunda-kalma-suresi/b96a7ee5-7134-4af6-9223-f8c71751fc1d
- https://www.mackolik.com/puan-durumu/t%C3%BCrkiye-trendyol-s%C3%BCper-lig/2026-2027/istatistik/482ofyysbdbeoxauk19yg7tdt

This confirms visible product coverage, not a machine-readable schema, historical depth for every league, or permission for automated bulk retrieval. Until a permitted structured feed is available, only values actually reviewed on the page may be imported. Keep xG and any metric not yet represented by the canonical archive contract in the source review sheet; do not coerce it into a count field.

## Required Maçkolik history per pilot fixture

For each target match, resolve the exact Maçkolik match identity and both team identities. Retrieve each team's prior matches only (strictly before the target kickoff), with home/away context. The first evaluation window is the latest 10 eligible matches per team; do not silently substitute fewer matches.

Capture only fields actually present in the source:

- full-time and half-time score;
- corners;
- total shots and shots on target;
- fouls and offsides;
- yellow and red cards;
- possession and passes where present;
- saves and xG where present;
- first-half/full-time periods only when the source explicitly provides those periods.

Missing values remain missing. Never turn null, absent, or unreported statistics into zero. Never copy match-total statistics onto both teams. Preserve provider match ID, team IDs, competition/season, kickoff timestamp/timezone, fetch timestamp, source URL, and observed schema version.

## Nesine market handling

For each of the five fixtures:
1. Capture the exact Nesine match and all open markets.
2. Pass only runtime-issued, meaning-verified selections to the bots.
3. Keep each market's exact settlement period, line, selection and team identity.
4. Keep only the European lines already supported by the app; never create quarter-lines or default selections.
5. Do not reactivate player markets.
6. Do not infer that a market is open because it exists in the canonical catalogue.

## Pilot bot evaluation

A fixture is considered data-ready only when:
- both teams and the target match are resolved unambiguously;
- the prior-match window is genuinely available and time-safe;
- each observation has a stable source identity, match identity, metric definition, period, unit, timestamp and evidence reference;
- source health is available at forecast generation time;
- each market is routed to exactly one specialist owner.

For each Nesine market, the bot must return one of:
- a forecast backed by eligible, pre-kickoff evidence and a calibrated model;
- insufficient data;
- blocked due to identity, meaning, source or settlement ambiguity.

A market with no supporting Maçkolik statistic receives no prediction. The bot must not manufacture a proxy statistic or a probability.

The pilot succeeds only after all five fixtures complete this pipeline, market coverage is reported per fixture, and chronological out-of-sample evaluation beats the relevant simple baseline. A successful pilot is then eligible for a wider league rollout; it does not automatically certify every league or market.

## Implementation update — 2026-12-09

A first Maçkolik-specific archive adapter now exists:

- `src/domain/bets/mackolik-reviewed-page-adapter.ts` accepts facts entered after a human reviews a publicly viewable Maçkolik match page.
- It validates HTTPS source URLs on the Maçkolik domain and a review timestamp.
- It reuses the existing archive observation mapper, preserves the source page URL in each observation's evidence reference, and leaves missing fields absent.
- It does not make network requests, scrape pages, discover endpoints, or bypass access controls.
- All resulting observations remain `secondary`; this adapter does not unlock production forecasts under the current official-and-complete evidence gate.
- Six focused tests now cover source URL validation, credential-bearing URLs, malformed event/match identities, missing statistics and the secondary-authority rule. The adapter rejects malformed identities without throwing. The tests are committed but have not yet been executed in a repository test environment.

This creates a traceable Data Pool import path while the automated-access and production-evidence questions remain unresolved.

## Existing Tahminsel integration points

- `src/domain/bets/stat-provider-adapter.ts` already recognizes `mackolik` as a provider ID, but no Maçkolik field mapping is currently verified.
- `src/domain/bets/imported-archive-observation-adapter.ts` can normalize per-team historical observations; imported observations are currently secondary and are not production-eligible.
- `src/domain/engines/experimental-statistics-model.ts` is experimental. It is not a production prediction model.
- Production bot contracts currently require official, complete, provenance-backed observations.

Do not weaken these gates to make the pilot appear successful. The next implementation step is to obtain and validate a real Maçkolik historical-statistics response through a permitted access route, then add exact field mappings and fixture-based parser tests without editing existing tests.
