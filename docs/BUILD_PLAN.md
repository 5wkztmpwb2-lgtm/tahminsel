# Tahminsel V2 build gates

## Gate 1 — Betting semantics (current)
- [x] Establish canonical market/selection data types.
- [x] Encode the nine half-time/full-time labels.
- [x] Make unverified rules explicit instead of guessing.
- [ ] Collect primary rule evidence from Nesine, İddaa, Bilyoner, Oley, and Misli.
- [ ] Add bookmaker-specific raw-label mappings.
- [ ] Add settlement examples and contradiction tests.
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
