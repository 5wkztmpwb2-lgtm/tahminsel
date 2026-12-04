# Betting semantics research log

Research date: 2026-12-04

This is a source-backed research register, not a claim that every operator/feed mapping is complete. A market stays non-production until its exact raw label, settlement condition, void rules, and operator-specific exceptions are verified.

## Official sources reviewed

1. **İddaa — İlk Yarı Sonucu ve İlk Yarı Karşılıklı Gol**
   https://www.iddaa.com/yardim/futbol/detay/ilk-yari-sonucu-ve-karsilikli-gol-7449
   - The combined market asks for both first-half result and whether both teams score during the first half.
   - Both parts must be correct.
   - Six outcomes are described: 1+Var, 1+Yok, 0+Var, 0+Yok, 2+Var, 2+Yok.
   - Important: this is not the same market as half-time/full-time and must have its own canonical ID and six selections.

2. **Bilyoner — Futbol Bahisleri**
   https://yardim.bilyoner.com/hc/tr/articles/14820679057937-Futbol-Bahisleri
   - First-half result and second-half result each have 1 / 0 / 2 outcomes.
   - First-half/full-time is a nine-outcome combined market.
   - Bilyoner writes draw as 0 in its examples (e.g. 1/0); Tahminsel's internal canonical draw token is X.
   - First-half 1.5 goals: under wins at 0–1 total goals; over wins at 2 or more.
   - These descriptions support the vocabulary and examples, but do not replace a source-specific settlement record for every feed.

3. **Bilyoner — İlk Yarı / Maç Sonucu**
   https://yardim.bilyoner.com/hc/tr/articles/22942299548049-%C4%B0lk-Yar%C4%B1-Ma%C3%A7-Sonucu
   - Explicitly describes all nine HFT outcomes and their meanings.

4. **İddaa — official football help catalogue**
   https://www.iddaa.com/yardim/futbol
   - Lists first-half BTTS, second-half BTTS, first-half score, half-time/full-time, both halves over, corners, cards, offsides, shots, throw-ins, and numerous other market families.
   - Catalogue presence is not sufficient evidence for the detailed settlement of every market.

5. **Official İddaa game rules PDF**
   https://sc.nesine.com/10911828458/www/docs/Iddaa_Oyun_Kurallari.pdf
   - Rule (5) describes first-half/full-time as a combined result market and excludes extra time.
   - Rule (21) describes BTTS for first half, second half, or full match. In this version, own goals count for BTTS.
   - Rule (22) describes total-goals lines/ranges and explicitly includes period/team scope.
   - The rulebook contains market-specific postponement and settlement clauses; do not generalize one market's clause to all markets.

6. **Nesine — football catalogue**
   https://www.nesine.com/iddaa/futbol
   - Shows a wide and changing catalogue including match result, totals, BTTS, HFT, corners and more.
   - This is catalogue evidence only, not a complete rulebook.

## Canonical modeling decisions

- Internal draw outcome is `X`; operator adapters may map `0` to `X` only for a verified result field.
- HFT canonical selections: `1-1, 1-X, 1-2, X-1, X-X, X-2, 2-1, 2-X, 2-2`.
- First-half result + first-half BTTS is a separate six-outcome market; it must never be normalized as HFT.
- Every market must explicitly record period scope (first half, second half, full match, extra time if offered), event scope, and result basis.
- Own-goal treatment is operator/rule-version-specific. The reviewed İddaa rules PDF says own goals count for BTTS; never hard-code a universal exclusion.
- “Both halves BTTS” is not ordinary full-match BTTS. It requires both teams to score within each specified half and must be modeled as a distinct compound condition once the exact operator definition is sourced.
- “+6 goals” cannot be inferred from its label alone. It may represent a 6+ range or a particular total-goals market; bind it only after exact feed and rule verification.
- A display label is not a settlement rule. Preserve evidence URL, operator, retrieval/check time, rule version, and verification status.

## Remaining verification work

- Exact raw feed market/selection labels for Nesine, İddaa, Bilyoner, Oley, and Misli.
- Detailed operator-specific settlement differences and void rules.
- Official Oley and Misli rules documentation.
- Exact definitions and settlement examples for the priority markets: first-half BTTS; first-half other score; both halves BTTS; first-half goals 1 & 2; +6 goals.
- Automated examples for wins, losses, voids, postponements, abandoned matches, own goals, and extra time.

Prediction engines must reject any mapping marked `unverified` or `conflicted`.
