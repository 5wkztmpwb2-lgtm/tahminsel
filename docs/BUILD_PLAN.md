# Tahminsel V2 — active build plan

## Fixed product scope

Exactly three isolated specialist bots are in scope:

- Goals and match result
- Match statistics
- Player performance

All three feed the shared Bahis Anlamlandırma Motoru and then the central decision and coupon engine. Betting-market semantics, bookmaker mapping and settlement verification are shared infrastructure, not specialist bots.

The player bot may analyze only player-identified observations with explicit metric mappings. Team-level statistics must never substitute for player-level evidence.

## Implemented foundations

- Canonical market and selection vocabulary, including all nine half-time/full-time outcomes.
- Separate six-outcome first-half result + first-half BTTS semantics.
- Four first-half/second-half BTTS combinations.
- Explicit unknown handling and 0/X normalization.
- Exact bookmaker-scoped mappings; unknown and conflicting labels fail closed.
- Dynamic statistic-line templates; no fabricated fixed thresholds.
- Raw bookmaker snapshot capture with source and retrieval provenance. Added a validated Nesine event-code deep-link helper and a real fixture audit sample (Kasımpaşa–Göztepe, event 3359622) showing player goal, 2+ goals, first scorer, assists, goalkeeper saves and special player markets on the public fixture page; this is a manual public-page reference, not an authenticated/live odds API integration.
- BSD archive ingestion with availability-gated sections, durable checkpoints and quota guards.
- PostgreSQL persistence, idempotent event writes, checkpoint compare-and-swap and shared quota ledger.
- Bounded archive repair for failed sections.
- Three isolated specialist bot contracts (goals/result, match statistics, player performance) and central decision integration. The BSD-backed pipeline now routes verified player selections to the player bot and loads history only for the selected player IDs; player predictions require an official squad tied to the exact fixture, with duplicate/conflicting squad identities rejected.
- Four-tab dashboard with live archive counts, per-market readiness by Nesine-style category, all three specialist bots represented, and separate coupon-settlement readiness vs coupon-generation gating.
- Fixed-odds coupon settlement domain engine for singles, system combinations, banker selections, misli, void legs at 1.00, pending/unsupported legs, total return and net profit/loss; bridged directly from canonical market settlement results.
- Durable PostgreSQL coupon ledger migration and transaction-safe persistence adapter for coupon headers, legs, official evidence references, immutable settlement revisions, columns, returns and net profit/loss. This is separate from the BSD archive and does not call the BSD API.

## Remaining work — priority order

1. Finish and verify the historical backfill across the approved leagues and seasons. Preserve resumability and do not impose an arbitrary match cap. The daily BSD API quota is reserved exclusively for this data-pool growth; never consume it for development, testing, mapping audits or prediction checks.
2. Verify production Supabase connectivity and reconcile archived counts against checkpoints and league-season coverage.
3. Complete match-statistics model validation using metric-specific, complete and source-backed history.
4. Calibrate the goals/result model and validate probabilities out of sample.
5. Connect an official fixture-specific lineup/squad provider, then validate the player-performance model only where selected-player identities, market-specific metrics and historical evidence are complete. A squad from another fixture must never authorize a player market.
6. Use the linked Nesine fixture audit sample to expand exact player-market label mapping and verify player identities, thresholds, odds and settlement clocks per fixture; then finish operator-specific settlement evidence and void/interruption rules before enabling affected markets. Do not treat a single fixture as proof that every player market is always offered.
7. Review and apply `docs/storage/005_tahminsel_coupon_ledger.sql` through the approved Supabase migration process; do not apply schema changes through the read-only audit workflow.
8. Connect the coupon ledger adapter to the actual bot-generated coupon lifecycle and expose prepared/completed coupon history and P/L in the dashboard.
9. Connect official result/lineup/stat provider adapters to settlement contracts; unsupported or incomplete evidence must remain pending.
10. Build coupon generation only from eligible, meaning-verified markets, verified current odds and validated forecasts.
11. Bind live archive, all three bot statuses, and eligible coupon data to the existing approved dashboard without redesigning it.

## Release gates

- `npm test` must pass.
- `npm run typecheck` must pass.
- Production database checks must use the configured Supabase connection; a local CI PostgreSQL smoke test is not proof of production connectivity.
- No market is production-ready without exact source mapping, settlement scope and focused tests.
- No prediction is production-ready without sufficient, complete historical evidence and validated calibration.
- Backfill completion must be demonstrated by database counts, checkpoint state and league-season coverage — not inferred from API request totals.
