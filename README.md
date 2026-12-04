# Tahminsel V2

Clean-slate rebuild of Tahminsel on an isolated branch. The legacy default branch is not modified.

## First development gate
The first deliverable is the shared betting-language and settlement-semantics layer. Prediction engines must not consume raw bookmaker labels directly.

## Architecture
- `src/domain/bets`: canonical market and selection vocabulary; source-specific mappings; settlement-rule provenance.
- `src/domain/matches`: canonical match identity and source reconciliation.
- `src/engines`: three independent expert engines (goals/results, match statistics, player performance).
- `src/decision`: cross-engine consistency and central decision logic.
- `src/coupons`: system coupon construction and settlement.
- `src/quality`: validation, provenance, completeness, and test gates.

## Non-negotiable data rules
- Never invent missing markets, odds, statistics, or settlement rules.
- Preserve source and retrieval provenance for every imported fact.
- Keep unknown or conflicting data explicitly unknown/conflicted; do not silently guess.
- A market mapping is not production-ready until its meaning and settlement rule are source-verified and tested.
- Predictions are probabilities, not guarantees.

## Development
Node.js 20+.

```sh
npm install
npm test
npm run typecheck
```
