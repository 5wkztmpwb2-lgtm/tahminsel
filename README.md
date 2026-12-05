# Tahminsel V2

Tahminsel V2 is a clean rebuild on the isolated `v2-clean-start` branch.

## Product scope

The prediction system has exactly two specialist bots:

1. **Goals and match result** — goals, BTTS, scores, half-time/full-time and match-result markets.
2. **Match statistics** — team and match statistics such as corners, cards, shots, offsides, fouls and possession.

They feed a shared central decision and coupon engine. Betting-market meaning and source verification are shared data prerequisites, not a separate prediction bot.

**Out of scope:** player betting, player statistics, player-performance analysis and any player-specific bot or market. Do not reintroduce these under another name.

## Core areas

- `src/domain/bets`: canonical market vocabulary, bookmaker mappings, source evidence, settlement and validation.
- `src/domain/engines`: the two specialist bots and central decision engine.
- `scripts` and `.github/workflows`: BSD historical archive ingestion, quota controls, read-only audits and dashboard publishing.
- `docs/storage`: PostgreSQL/Supabase archive schema, migrations and setup instructions.
- `tests`: unit, integration and quality-gate coverage.

## Data integrity rules

- Never invent missing fixtures, markets, odds, statistics or settlement rules.
- Preserve source identity, retrieval time and evidence provenance.
- Keep unknown, incomplete and conflicting data explicit; fail closed rather than guessing.
- Archive completed-match data idempotently and resume from durable checkpoints.
- Do not spend BSD API quota on requests beyond the configured budget.
- Predictions are probabilities, not guarantees.

## Development

Node.js 20+.

```sh
npm install
npm test
npm run typecheck
```
