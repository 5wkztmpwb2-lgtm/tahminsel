# Tahminsel V2 build gates

## Gate 1 — Betting semantics (current)
- [x] Establish canonical market/selection data types.
- [x] Encode all nine half-time/full-time outcomes.
- [x] Separate first-half result + first-half BTTS as a six-outcome market.
- [x] Normalize known 0/X draw labels without guessing unknown labels.
- [x] Implement score outcome evaluation for HFT and first-half result + BTTS.
- [x] Implement first-half score Other and both-teams-score-in-both-halves evaluation.
- [x] Add a fail-closed production mapping gate and raw-label conflict detection.
- [x] Add a GitHub Actions test/typecheck workflow.
- [ ] Confirm automated workflow execution and fix any failures.
- [ ] Complete source-by-source raw feed mapping for Nesine, İddaa, Bilyoner, Oley, and Misli.
- [ ] Verify special settlement cases and attach evidence to every production mapping.
- [ ] Pass all semantics tests before any prediction engine consumes the catalog.

## Gate 2 — Data integrity
- [ ] Source adapters and provenance.
- [ ] Match identity resolution and duplicate detection.
- [ ] Odds and statistics validation.
- [ ] Archive completeness and 24-hour completed-match lifecycle.

## Gate 3 — Expert engines
- [ ] Goals and match-result engine.
- [ ] Match-statistics engine.
- [ ] Player-performance engine.

## Gate 4 — Central decision and coupons
- [ ] Cross-engine consistency checks.
- [ ] Probability calibration and risk labels.
- [ ] System coupon construction, freeze, settlement, and ledger.

## Gate 5 — Product interface and operations
- [ ] Four main tabs: System Status, Prediction Bot, Ready Coupons, Data Pool.
- [ ] Automated tests, monitoring, scheduled jobs, and recovery procedures.
