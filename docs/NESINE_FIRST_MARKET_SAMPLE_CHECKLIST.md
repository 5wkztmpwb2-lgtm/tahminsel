# Nesine — First Production Market Capture Checklist

Date: 2026-12-05
Target branch: `v2-clean-start`
Status: **Preparation only — no live Nesine feed or production mapping is approved.**

## First market

Start with **Maç Sonucu (1X2)** only. It is the smallest useful end-to-end market and avoids the unresolved first-half-result + BTTS semantics.

Expected canonical outcomes:

| Canonical ID | UI label | Meaning |
|---|---|---|
| `1` | `1` | Ev sahibi kazanır |
| `X` | `0` | Beraberlik |
| `2` | `2` | Deplasman kazanır |

Incoming `0` and `X` may normalize to canonical `X`, but the original raw selection label must remain stored unchanged.

## Required genuine sample

Provide one current, completed or upcoming Turkish fixture response from an authorized Nesine feed or a provider with written proof of direct/licensed Nesine-origin data. The sample must be sanitized without changing market fields, selection fields, IDs, values, or response structure.

Required fields:

- Source/provider product name, API version and documented endpoint path (no credentials).
- Explicit upstream bookmaker identity and stable bookmaker ID.
- Stable source event ID and fixture identity (teams, competition, kickoff timestamp/timezone).
- Raw market ID and exact raw market name for Maç Sonucu.
- Raw selection IDs and exact raw selection names for all three outcomes.
- Decimal odds for each outcome, or an explicit suspended/removed state.
- Market period and shape (e.g. full-time / moneyline), as defined by the provider.
- Provider fetch/update timestamp and the meaning/timezone of each timestamp.
- A field-level provenance statement: upstream raw, provider-normalized, or provider-generated.
- Written confirmation that the price is individually attributable to Nesine, not consensus or another bookmaker.
- Written permission for the intended storage, analysis and in-app display.

## Acceptance checks

The sample is not accepted until all checks pass:

1. Bookmaker identity resolves to Nesine and cannot be inferred from a display label alone.
2. Event, market and all three selection identifiers are present and stable.
3. Raw labels and IDs are preserved byte-for-byte / value-for-value before canonical normalization.
4. The three outcomes map exactly to canonical `1`, `X`, `2`; no fuzzy aliases.
5. Prices parse as valid decimal odds greater than 1, or the documented state is retained without fabricating a price.
6. Fetch time, provider version, sanitized source reference and SHA-256 of exact response bytes are recorded.
7. Unknown fields, changed labels, wrong bookmaker attribution or missing outcomes are quarantined.
8. Storage and display rights are confirmed in writing.

## Explicitly not sufficient

- A public Nesine fixture page or screenshot without raw source IDs.
- BSD consensus odds attributed to Nesine.
- An aggregator response whose `bookmaker` key says Nesine but whose upstream origin is undocumented.
- Synthetic JSON, hand-written IDs, or test fixtures.
- A successful HTTP request without field-level provenance and usage rights.

## After acceptance

1. Add the sanitized genuine response as a test fixture, with secrets removed.
2. Implement a dedicated Nesine adapter with a strict documented schema/version allowlist.
3. Keep the generic raw-response adapter untrusted and unable to mint native provenance.
4. Add tests for exact source identity, raw ID/label preservation, 1/X/2 mapping, price/state parsing, hash reproducibility and quarantine.
5. Only then add the three production mappings and enable the Maç Sonucu market.
6. Run the complete quality gate before reporting the market as production-ready.

Until the sample and provenance evidence pass review, `PRODUCTION_SOURCE_MARKET_MAPPINGS` stays empty and no bot receives Nesine selections.
