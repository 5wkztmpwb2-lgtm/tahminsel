# Tahminsel V2 build gates

## Product scope clarification (2026-12-05)
- Player betting markets are excluded from the product: do not display, price, recommend, or add player-prop selections to system coupons.
- The player-performance specialist may remain as an analysis-only engine for non-betting match context; its output must not become a player-market forecast or coupon leg.
- Player-market eligibility, settlement and statistical code retained in the repository is dormant/reference-only until explicitly re-approved; it does not authorize product activation.
- The active betting engines remain goals/match-result and match-statistics, behind the shared betting-semantics and central-decision gates.


## Gate 1 — Betting semantics
- [x] Canonical market and selection types.
- [x] Nine half-time/full-time outcomes.
- [x] Six first-half result + first-half BTTS outcomes, kept separate from HFT.
- [x] Four first-half/second-half BTTS combination outcomes, including Evet/Evet.
- [x] Explicit unknown handling for unsupported labels and 0/X normalization helper.
- [x] Strict normalizers for six-way first-half result + BTTS and four-way half-by-half BTTS.
- [x] Score-based HFT and first-half combination settlement functions.
- [x] First-half exact score/Other and both-halves BTTS settlement helpers.
- [x] Initial catalogue across result, double chance, goals, half goals, BTTS, corners, cards, offsides and shots.
- [x] Fail-closed source mapping validation and raw-label conflict detection.
- [x] Exact bookmaker-scoped mapping registry (unknown/fuzzy labels blocked).
- [x] Total-goals range settlement (0–1, 2–3, 4–5, 6+) including six goals in the 6+ bucket.
- [x] Dynamic line placeholders instead of invented fixed lines for statistics markets.
- [ ] Verify the exact operator feed label for “İlk Yarı Gol Var 1 & 2”; its semantic scope is already modeled as first-half result (1/X/2) × first-half BTTS (Var/Yok), six outcomes.
- [x] GitHub Actions test/typecheck workflow file.
- [x] Confirm GitHub Actions executes successfully: current test and typecheck workflow verified on the active V2 branch.
- [x] Record Misli official rulebook scope for normal time, first-half/second-half result, HFT and BTTS own-goal exclusion; exact feed labels remain unverified.
- [x] Record Nesine-hosted official İddaa rulebook semantics for normal-time/half-result scopes, BTTS own-goal inclusion and corner counting; raw feed labels remain unverified.
- [x] Correct Misli BTTS own-goal treatment from its official rulebook: own goals count for team-level BTTS; player-scorer exclusions are a separate market rule.
- [ ] Verify every market's raw feed labels separately for Nesine, İddaa, Bilyoner, Oley and Misli.
- [x] Add a provider-neutral raw bookmaker snapshot capture boundary that preserves source event, timestamp, payload version, raw labels and odds; only exact verified mappings enter accepted output and all unknown/conflicted labels are quarantined.
- [ ] Add exact operator-specific settlement evidence and void rules.
- [x] Record the documented football postponement/interruption baseline for Nesine-hosted İddaa rules and Bilyoner, including the next-calendar-day (not rolling 24-hour) boundary and irrevocably-determined-selection exception; record Misli weekly-market voiding as a separate scoped rule. Oley's agreement points to Spor Toto rules; general rule 15 is recorded as a scoped baseline for confirmed Oley fixed-odds İddaa products. Live settlement payload verification remains outstanding.
- [x] Record the current Spor Toto fixed-odds plan as Oley's governing baseline for confirmed fixed-odds İddaa products: restart-from-beginning uses the interruption score; postponed/cancelled/interrupted events use the next-calendar-day rule; only irrevocably determined selections survive interruption. No second-half market exception is enabled under the current plan.\n- [x] Implement a fail-closed Oley fixed-odds rule-15 settlement decision layer with match-country calendar-day/timezone handling and distinct interruption/restart/resume paths; focused tests authored, CI verification pending.\n- [ ] Add tests for cards, corners, offsides, shots, player participation, own goals, extra time, postponement and abandoned matches.
- [ ] Do not release any mapping as production-verified until evidence-backed tests pass.

## Gate 2 — Data integrity
- [x] Generic statistic provider adapter with source evidence and fail-closed unverified mappings.
- [x] Team-side aggregation for count statistics with missing/null values blocked.
- [x] BSD stat field paths verified against published OpenAPI schema (full-time + first-half).
- [x] BSD per-match statistics availability gate using `available.stats` and `stat_keys`.
- [x] Independent BSD shotmap event adapter for shot totals and shots on target.
- [x] Preserve BSD aggregate stats and shotmap as separate definitions; do not reconcile known upstream discrepancies.
- [ ] Verify stable shot-event identifiers and explicit period fields before enabling half-specific shot markets.
- [ ] Verify a live authenticated BSD response and compare it with the documented schema.
- [ ] Implement production provider adapters for BSD, SofaScore, Livesport and Maçkolik with separate metric definition IDs.
- [x] BSD archive envelope with stable source:event identity, fetch timestamp, section presence and coverage provenance.
- [x] Bounded BSD archive ingestion worker: finished-event pages, availability-gated sections, provenance envelopes and checkpoint-last commits.
- [x] Per-invocation hard API request budget reserves the worst-case endpoint count; no request is sent beyond the cap.
- [x] Parse BSD RateLimit remaining-request metadata and stop archive ingestion/pagination before another call when the server reports zero daily quota.
- [x] Add PostgreSQL-backed shared quota reservations and provider-header reconciliation across workers.
- [x] Mandatory event/availability failures, quota exhaustion and HTTP 429 leave the archive checkpoint unchanged; no blind automatic retries.
- [x] Optional section failures are isolated and persisted as explicit `failed` status while successful sections and the page checkpoint commit.
- [x] Add a bounded repair worker that selects archived events with failed sections and retries only those sections under the shared quota guard; page checkpoints are untouched.
- [x] Stop the repair worker globally after a provider zero-quota response; persist successful section repairs before propagating quota reservation failures or HTTP 429.
- [x] Run archive section repair and shared quota-ledger integration tests against an ephemeral PostgreSQL 16 service in CI.
- [x] Generate league-season coverage and data-integrity summaries directly from PostgreSQL JSONB archive records; validate identity, payload shape, failed-section counts and market/stat availability.
- [ ] Schedule the repair worker in production and verify a live PostgreSQL repair cycle, including provider 429 handling.
- [x] Serialize BSD section repair workers across processes with a PostgreSQL session advisory lock; lock is held on a dedicated checked-out connection for the full bounded repair run and released in `finally`.
- [ ] Schedule the repair worker in production only after live PostgreSQL connection, quota-window bootstrap and lock behavior are verified.
- [x] PostgreSQL baseline schema for archive records and resumable league-season checkpoints; provider-neutral until a database is provisioned.
- [x] Driver-neutral PostgreSQL persistence adapter with idempotent event/checkpoint upserts, checkpoint recovery, safe create-or-resume initialization and transaction-aware page commits.
- [x] Concurrent checkpoint initialization uses insert-if-absent and reloads the authoritative row.
- [x] Archive page commits use checkpoint compare-and-swap; stale workers cannot overwrite progress and transactional event writes roll back on conflict.
- [x] Checkpoint processed-event IDs use a normalized unique-key ledger instead of a growing JSONB array; restart validates ledger count against the committed offset.
- [x] Structural node-postgres Pool adapter with client checkout, BEGIN/COMMIT/ROLLBACK and guaranteed release.
- [x] Provider-neutral PostgreSQL setup runbook and rollback-safe SQL smoke test prepared.
- [x] Supabase-specific PostgreSQL provisioning guide prepared; live project provisioning and connection verification remain external pending steps.
- [ ] Provision PostgreSQL, configure DATABASE_URL securely, apply archive and quota schemas, and execute the live insert/read/rollback cycle.
- [ ] Run the coverage/integrity report against the provisioned historical archive and reconcile any reported identity or payload-shape issues.
- [ ] Configure the provider-defined quota-window key and bootstrap the first remaining-quota observation before parallel workers start.
- [ ] Source adapters and per-field provenance for all match, odds and player data.
- [x] Stable BSD source-event upsert key; cross-provider match identity resolution and source conflict handling remain pending.
- [ ] Odds/statistics completeness, freshness and plausibility checks.
- [ ] Validate provider-specific shot and shots-on-target definitions; never merge non-equivalent metrics.
- [ ] Completed-match archive lifecycle (retain all available match, stats and market data).

## Gate 3 — Expert engines
- [x] Experimental goals and match-result baseline: independent Poisson for match result, BTTS and European half-goal totals; requires at least five distinct official prior matches per team/metric, rejects conflicting same-match history, and remains blocked from production because calibration is experimental.
- [ ] Match-statistics prediction model and market/metric-specific validation.
- [ ] Player-performance prediction model with participation and event-period validation.

## Gate 4 — Central decision and coupons
- [x] Add the central cross-engine consistency gate: validates each bot envelope, match identity, meaning-verified selection, bot market ownership and provenance; duplicate/invalid bot outputs are rejected. Focused tests and TypeScript checks passed in run `47417032193`.\n- [ ] Calibrated probabilities and out-of-sample market-specific validation.
- [ ] System coupon construction, freeze, settlement and ledger (blocked until verified operator odds and calibrated forecasts are available).

## Gate 5 — Product interface and operations
- [x] Four main tabs: System Status, Prediction Bot, Ready Coupons, Data Pool (static dashboard shell deployed successfully to GitHub Pages; live backend data binding remains pending).
- [ ] Monitoring, scheduled jobs, recovery procedures and verified end-to-end tests.


## Gate 1 — Operator settlement progress (2026-12-04)
- [x] Oley fixed-odds İddaa rule-15 decision helper implemented with explicit product-scope gating; tests and TypeScript checks passed on commit `179d420`.
- [x] Misli weekly special-market rule documented and implemented as a separate, scope-gated policy; tests authored. CI verification is pending.
- [x] Bilyoner's published postponed/interrupted-match wording documented, including next-calendar-day boundary and irrevocably-determined-selection exception.
- [ ] Reconcile Bilyoner help wording with the current official fixed-odds programme rules before implementing any Bilyoner-specific second-half interruption exception.
- [ ] Verify the exact Bilyoner, Misli and Oley product/feed identities and official settlement payloads before production activation.
- [ ] Add a separately modeled handicap match-result family to Oley's second-half interruption exception only after the market catalogue and official rule scope are reconciled.


## Gate 1 — Current-rule correction and latest verification (2026-12-04)
- [x] Locate the current 26.11.2024 Spor Toto official İddaa plan linked by Bilyoner; it supersedes the older PDF wording previously used for Oley's second-half interruption exception.
- [x] Correct Oley policy: remove the unsupported second-half market exception; settle only explicitly irrevocably-determined selections after interruption, void explicitly unresolved selections at 1.00 after the local calendar-day deadline, and block unknown finality.
- [x] Add a fail-closed test for unknown interruption-selection finality.
- [x] Model Misli weekly market fixture status as an aggregate across all fixtures, not as a single-match status.
- [ ] Run and verify CI for the current branch head after the Oley correction and Misli weekly policy changes.

- [x] Share the current Spor Toto fixed-odds settlement core between Oley and Bilyoner with explicit operator-specific entry points; both remain gated to confirmed fixed-odds İddaa products.
- [ ] Verify Bilyoner player-market interrupted-match exceptions separately; do not assume generic match-market settlement covers player props.
- [x] Expose the same current-plan fixed-odds settlement core through explicit Nesine and direct İddaa entry points; every wrapper remains blocked unless product scope is confirmed.
- [x] Expose Misli ordinary fixed-odds products through the shared current Spor Toto settlement core; keep Misli weekly special markets on their separate scoped policy.


## Player-market eligibility gate (2026-12-04)
- [x] Verify iddaa and Bilyoner published football player-market eligibility terms.
- [x] Add strict pre-match/live eligibility policy with explicit operator/product scope.
- [x] Model first-goal and last-goal scorer chronology separately from ordinary first-XI player markets.
- [x] Keep unknown participation/event chronology fail-closed; add tests and export API.
- [ ] Verify Nesine, Oley and Misli player-market terms independently before enabling their profiles.
- [ ] Add per-market event-period definitions (90 minutes vs 90+extra time) and statistical settlement rules for goals, cards, assists, shots, passes, tackles, offsides and goalkeeper saves.
- [ ] Verify event feed source/provenance and official result evidence before production settlement.


## Player-market semantics gate
- [x] Add documented player-market eligibility checks for confirmed Iddaa and Bilyoner football products; unsupported operators and unknown participation remain blocked or pending.
- [x] Add operator-, market- and phase-specific 90-minute versus 90-minutes-plus-extra-time profiles for the player markets explicitly covered by current Iddaa and Bilyoner help pages.
- [x] Exclude penalty shootouts from both documented player-market time scopes.
- [ ] Verify current Nesine, Oley and Misli player-market terms before enabling their profiles.
- [x] Add generic player-statistic reconciliation for exact match/player/metric-definition identity, complete official-source gating, conflict detection and cumulative first-half/full-time counts; derive second-half counts only by full-time minus first-half.
- [x] Add European over/under player-stat settlement for first-half, second-half and full-time periods; secondary-only, incomplete, unknown, conflicted and invalid-line inputs fail closed. Tests and TypeScript checks passed in CI run `47375202405`.
- [ ] Add event-level market-specific settlement definitions and official source evidence for player goals, cards, assists, passes, tackles, shots, saves and other supported player statistics.
- [ ] Confirm every newly added player-market rule with focused tests and a green V2 quality workflow before treating the gate as complete.


## Gate 3 — Expert engine contracts (2026-12-04)
- [x] Define one versioned input contract shared by the goals/result, match-statistics and player-performance bots; inputs accept only selections whose market meaning has already been verified.
- [x] Define a common per-market forecast output with explicit priced/insufficient-data/blocked states, probability bounds, confidence, source provenance and evidence references.
- [x] Add fail-closed output validation for match identity, verified selection membership, duplicate forecasts, probability bounds and provenance requirements; focused tests added.
- [x] Verify the expert bot contract tests and TypeScript checks in the V2 quality workflow; latest specialist-bot tests and typecheck passed in run `47415920156`.
- [x] Implement all three specialist engine execution boundaries against this shared contract; raw bookmaker labels cannot be reinterpreted by the bots. The statistics and player engines require complete official observations, evidence provenance and a validated model.

- [x] Add the first Goals and Match Result expert-bot boundary on the shared versioned contract; only canonical meaning-verified selections owned by this bot are considered.
- [x] Require an explicitly validated model before pricing; experimental/unavailable models, unsupported markets, missing complete official observations, invalid provenance and model execution failures fail closed.
- [x] Add focused tests for supported-market routing, provenance, secondary/incomplete data rejection and no invented probabilities.
- [ ] Integrate a trained and independently calibrated goals/result model; the current engine is an execution boundary and does not itself claim predictive accuracy.

- [x] Add an experimental independent-Poisson goals baseline using only prior, complete official team goals-for/goals-against observations; require at least five distinct prior matches per team metric and preserve evidence IDs.
- [x] Support only canonical full-time match-result (1/0/2), BTTS (yes/no) and European half-goal total selections; reject unknown labels and Asian quarter-goal lines.
- [ ] Keep the baseline blocked from production pricing until out-of-sample backtesting, calibration and market-specific validation are completed. The engine remains explicitly marked experimental.


## Archive checkpoint note (2026-12-04)
- [x] Supabase live schema and rollback-safe smoke test verified; BSD archive run persisted 170 of 380 LaLiga 2021/22 finished matches with checkpoint/read-after-write counts matching.
- [ ] Resume the same checkpoint after BSD's daily 7,500-request quota resets at 00:00 UTC; the 429 stop did not advance the checkpoint beyond the last committed event.
- [x] Limit catalogue-discovery and credential-check workflows to relevant file changes so ordinary UI/engine commits do not repeatedly consume BSD API requests.

## 2026-12-05 — independent technical check-up
- [x] Reject duplicate BSD event IDs both within an archive page and against IDs already present in the checkpoint; page offsets can no longer advance while silently deduplicating a repeated event.
- [x] Reject ambiguous duplicate expert-source health rows and source-health timestamps later than the bot output generation time.
- [x] Validate bot and forecast status enums, forecast confidence values, and reject an empty forecast set marked complete.
- [x] Surface catalog selections without an active specialist owner in central-decision warnings; explicitly identify the known disabled player-betting markets.
- [x] Require every specialist output to include a result (priced, insufficient or blocked) for every meaning-verified selection owned by that specialist; missing selections are rejected.
- [x] Reject bot IDs that collide with inherited JavaScript object properties; malformed runtime identities are handled as unknown bots without throwing.
- [ ] Market coverage remains incomplete: the canonical catalog currently contains 167 market definitions, while the active specialist ownership tables explicitly route 14 goal/result and 8 match-statistics market IDs. The remaining markets require reviewed ownership, source semantics and settlement/model support before production use.

## 2026-12-05 — player specialist policy and analysis boundary
- [x] Add an analysis-only player performance summary API. It aggregates exact player/metric/definition/period histories and exposes averages, maxima, latest values, match counts and evidence/source provenance.
- [x] Exclude secondary, partial, future, same-upcoming-match, unhealthy-source and ambiguous duplicate observations from player summaries.
- [x] Ensure player analysis emits no probabilities, forecasts, betting recommendations or coupon candidates.
- [x] Disable player betting forecasts at the player specialist boundary, even if a validated model is supplied; keep the player bot visible as analysis-only.
- [ ] Bind player analysis summaries to the UI after the historical pool and player-stat coverage are verified.
