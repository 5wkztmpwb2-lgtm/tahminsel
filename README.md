# Tahminsel V2

Tahminsel V2 is developed on the isolated `feature/three-bot-contracts-isolated` branch.

## Product scope

The prediction system has exactly three isolated specialist bots:

1. **Goals and match result** (`goals-and-result`) — goals, BTTS, scores, half-time/full-time and match-result markets.
2. **Match statistics** (`match-statistics`) — team and match statistics such as corners, cards, shots, offsides and fouls.
3. **Player performance** (`player-performance`) — player-specific goals, shots, shots on target, goalkeeper saves, passes, tackles, fouls, offsides and assists.

The Bahis Anlamlandırma Motoru verifies market meaning before routing. The central decision engine accepts only forecasts from each market's owning bot. Bots do not share observations or fill another bot's missing evidence.

## Data integrity and safety

- Never invent fixtures, markets, odds, statistics, player identities or settlement rules.
- Player observations use a player subject ID and an explicit metric mapping; team-level statistics cannot substitute for player data.
- If no validated model is configured, the specialist returns `status: "partial"` with `insufficient_data` forecasts and no probabilities. If a configured model has no eligible verified input for any market, the bot may return `status: "skipped"`, a non-empty `reason`, and `forecasts: []`. `blocked` remains a separate safety/eligibility outcome.
- One market with insufficient evidence is excluded without discarding other independently valid markets.
- Preserve source identity, retrieval time and evidence provenance; reject missing, incomplete, future-dated, duplicate or conflicting evidence.
- Missing bookmaker odds are distinct from missing analysis data. A probability forecast does not imply verified odds.
- Coupon and value-bet transfer remain disabled until a separate odds-verification gate is approved.
- This development phase must not trigger live database writes, BSD quota-consuming ingestion, or archive mutation.

## Core areas

- `src/domain/bets`: canonical market vocabulary, bookmaker mappings, source evidence, settlement and validation.
- `src/domain/engines`: three specialist bots, their contracts and central decision engine.
- `scripts` and `.github/workflows`: archive ingestion, quota controls and quality gates; do not run live quota/schema workflows as part of isolated bot tests.
- `tests`: unit, integration and quality-gate coverage.

## Development

Node.js 20+.

```sh
npm ci
npx vitest run tests/expert-bot-contracts.test.ts
npm run typecheck
```
