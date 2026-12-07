# Tahminsel — Operator-Native Adapter Contract

Date: 2026-12-05  
Target branch: `v2-clean-start`  
Status: **Design contract only — no provider adapter is approved or implemented.**

## Purpose

Define the security and evidence boundary required before any provider-specific feed can produce bot-facing, meaning-verified betting selections.

The existing provider-neutral capture path is intentionally fail-closed. It must not become trusted because a caller supplies `labelProvenance: "operator_native"`, a bookmaker name, or plausible market/selection IDs.

This document is a design gate, not evidence that any vendor currently meets it.

## Trust boundary

The only component allowed to establish operator-native provenance is a provider-specific adapter whose implementation is tied to a reviewed, versioned provider contract and a genuine sample response.

The generic ingestion boundary must continue to treat all caller-supplied provenance claims as untrusted. In particular:

- Never accept a caller-controlled boolean, enum, header, or JSON field as proof of native origin.
- Never allow an arbitrary caller to construct a trusted evidence token.
- Never infer native origin from a bookmaker display name, market label, ID shape, domain name, or successful HTTP response alone.
- Never promote aggregator-normalized or consensus odds to a named bookmaker's native feed.
- Never use fuzzy matching, translated aliases, or guessed selection semantics.

## Provider adapter prerequisites

Before implementation, archive and review all of the following:

1. Current provider documentation identifying the product, version, endpoint and authentication model.
2. Written confirmation of the upstream origin of each bookmaker price, including whether it is direct, licensed intermediary, normalized, or aggregated.
3. A genuine, current sample response for a Turkish fixture, with secrets and personal data removed but raw market/selection fields preserved.
4. A field-level provenance table classifying each relevant field as upstream raw, provider normalized, or provider generated.
5. Stable bookmaker, event, market and selection identifiers, with explicit period, market shape, line/handicap and settlement/state semantics.
6. Timestamp meaning, timezone, update cadence, suspension/removal behavior and odds format.
7. Written permission for the intended capture, storage, analysis and in-app display.

If the provider cannot demonstrate original upstream market and selection identifiers, its labels remain normalized and cannot be used to mint operator-native selections.

## Adapter implementation rules

A future adapter must:

- Be a provider-specific module with a fixed, reviewed parser and schema/version allowlist.
- Authenticate and call only the documented provider endpoint; validate the expected host and endpoint path.
- Capture exact response bytes before decoding or normalization and calculate SHA-256 over those exact bytes.
- Record fetch time, provider payload version, sanitized HTTPS source reference, source event ID and exact bookmaker identity.
- Preserve raw market and selection names/IDs without rewriting them; normalized display labels must be stored separately.
- Reject unexpected schema versions, missing required identifiers, bookmaker mismatches, malformed timestamps, invalid odds, unknown period/shape values and incomplete source identity.
- Never accept provenance metadata from the response body as authority unless the provider contract explicitly defines and authenticates that field.
- Keep secrets out of source URLs, logs, fixtures, commits and client bundles.

A successful network request is not sufficient evidence. A provider key named `Iddaa` is not, by itself, proof that its market labels are original İddaa labels.

## Internal evidence capability

The future trust mechanism must be capability-based:

- Only the reviewed provider-specific adapter may obtain the internal capability required to submit native evidence.
- The capability must not be constructible through exported generic functions, caller-provided flags, JSON fields or public object constructors.
- Generic capture APIs must remain unable to mint accepted operator-native selections.
- The adapter must pass the captured raw identity and provenance checks before the internal selection issuer can register an object.
- Bot-facing selections must retain runtime object-identity provenance; copying or spreading an issued object must not preserve trust.
- Expert bots must reject any selection that was not issued through this validated runtime path.

Do not implement a production issuer until a real provider contract and sample payload have been reviewed. Do not add a public `markVerified` / `trustSelection` helper.

## Mapping and market gates

Even a trusted raw source does not automatically make a market semantically valid.

Before a selection can be issued:

1. The source bookmaker must match the explicitly configured bookmaker identity.
2. The exact raw market and selection identifiers/names must resolve through the exact-match mapping registry.
3. The mapping must be supported by reviewed source evidence; no fuzzy aliases.
4. The catalog market and every required selection must be verified. A conflicted market is blocked as a whole.
5. Period, line, handicap, selection order and odds format must match the documented semantics.
6. Unknown, changed, incomplete or contradictory values must be quarantined.

### Existing unresolved semantic conflict

The first-half-result + first-half-BTTS market remains blocked because the official explanation for `2 ve Yok` conflicts with the outcome code. Do not map or issue that selection until the source owner resolves the contradiction with authoritative evidence. Do not silently infer that `2` means home or away from a translated label.

Draw normalization remains: incoming `0` and `X` may normalize to canonical `X`; the UI may display `0`. This normalization must not alter the raw evidence retained for audit.

## Required test matrix

A provider adapter cannot be approved until automated tests cover:

- Forged `operator_native` flags and forged provider/bookmaker IDs at generic boundaries.
- Aggregator-normalized and consensus feeds remaining quarantined.
- Wrong bookmaker, wrong event, unexpected host/path and unsupported schema version.
- Missing or changed raw market/selection IDs and labels.
- Unknown labels, fuzzy-only matches and conflicting catalog entries.
- A conflicted selection blocking the complete market.
- `0` / `X` draw normalization while preserving original raw labels.
- All nine HT/FT outcomes, including correct first-half/full-time ordering.
- Odds parsing, line/period/shape handling, suspension and removed-market states.
- Payload hash reproducibility from exact captured bytes.
- No expert model invocation when any source, mapping or semantic gate fails.
- Copied/spread selection objects failing runtime provenance checks.

Tests must use a sanitized, genuine provider sample fixture once one is supplied. Synthetic fixtures may test parser mechanics, but must never be represented as proof of provider provenance or market coverage.

## Rollout sequence

1. Obtain current written provider confirmation and a genuine sample response.
2. Review field provenance and license terms; record the decision in `ODDS_PROVIDER_EVALUATION.md`.
3. Add a sanitized raw fixture and a provider-specific parser with strict schema validation.
4. Test one simple, unambiguous market end-to-end; keep all other markets quarantined.
5. Implement the internal capability path only after the adapter and mapping evidence pass review.
6. Enable markets individually after their own source and semantic acceptance tests pass.
7. Verify CI results before describing any implementation or test as complete.

## Current decision

- No provider-specific native adapter is approved.
- The generic raw-response adapter remains untrusted/normalized by design.
- Production mapping registry remains closed for unverified labels.
- The conflicted first-half-result + BTTS market remains blocked.
- No production bot may receive selections from an unverified source.

**Next required input:** a genuine, current, sanitized Turkish-fixture sample and written field-provenance confirmation from a provider. Until then, continue hardening the fail-closed boundary; do not invent a provider contract.
