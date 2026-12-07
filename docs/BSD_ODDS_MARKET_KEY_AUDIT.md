# BSD Odds Market-Key Audit

- Audited: 2026-12-05
- Branch: `v2-clean-start`
- Archived event used for payload-shape verification: `656535`
- Audit mode: read-only Supabase query; no BSD API request and no database write
- Odds values intentionally excluded from audit output

## Observed archive-wide coverage keys

The archive contains 13 distinct `coverage.oddsMarkets` keys:

| BSD key | Canonical candidate | Handling |
|---|---|---|
| `1x2` | `match-result` | Recognized; selection payload still required |
| `double_chance` | `double-chance` | Recognized; selection payload still required |
| `btts` | `both-teams-to-score` | Recognized; selection payload still required |
| `draw_no_bet` | `draw-no-bet` | Recognized; selection payload still required |
| `over_under_05` | `total-goals-over-under`, line 0.5 | Recognized; selection payload still required |
| `over_under_15` | `total-goals-over-under`, line 1.5 | Recognized; selection payload still required |
| `over_under_25` | `total-goals-over-under`, line 2.5 | Recognized; selection payload still required |
| `over_under_35` | `total-goals-over-under`, line 3.5 | Recognized; selection payload still required |
| `total_corners` | `total-corners-over-under` | Recognized; exact line and selections still required |
| `corners_1x2` | `most-corners-team` | Recognized; selection payload still required |
| `red_card` | `red-card-occurs` | Recognized; selection payload still required |
| `asian_handicap` | — | Quarantined; source option/settlement contract not verified |
| `total_red_cards` | — | Quarantined; market meaning/settlement contract ambiguous |

## Observed normalized odds keys

The archive-wide scan found 11 distinct flat keys:

- `home_win`, `draw`, `away_win`
- `btts_yes`, `btts_no`
- `over_15_goals`, `under_15_goals`
- `over_25_goals`, `under_25_goals`
- `over_35_goals`, `under_35_goals`

These keys are normalized BSD aggregate-odds identifiers, not bookmaker-native market labels. They are handled by `bsd-odds-key-adapter.ts`, separately from the operator-specific production mapping registry.

## Safety rules

1. Exact-key matching only; no fuzzy aliases.
2. Draw is canonical `X`; the user-facing label remains `0`.
3. Only observed European half-goal lines are mapped. Quarter lines are not accepted.
4. Coverage keys identify market availability only. They do not prove that a selection/price is present and cannot independently authorize a prediction.
5. Unknown and quarantined keys remain blocked from prediction routing.
6. This audit does not populate `PRODUCTION_SOURCE_MARKET_MAPPINGS`; BSD aggregate keys do not prove Nesine or another bookmaker's raw labels.
