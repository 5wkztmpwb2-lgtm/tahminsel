# Betting semantics research log

Research date: 2026-12-04

This is a source-backed research register, not a claim that every operator/feed mapping is complete. A market stays non-production until its exact raw label, settlement condition, void rules, and operator-specific exceptions are verified.

## Official sources reviewed

1. **İddaa — İlk Yarı Sonucu ve İlk Yarı Karşılıklı Gol**
   https://www.iddaa.com/yardim/futbol/detay/ilk-yari-sonucu-ve-karsilikli-gol-7449
   - Combined market: first-half result plus whether both teams score during the first half; both parts must be correct.
   - Six outcomes: 1+Var, 1+Yok, 0+Var, 0+Yok, 2+Var, 2+Yok.
   - This is not half-time/full-time.

2. **İddaa — İlk Yarı Skoru**
   https://www.iddaa.com/yardim/futbol/detay/ilk-yari-skoru-7434
   - The market predicts the exact score at the end of the 45-minute period, including referee-added time.
   - “Diğer” covers all first-half scores not listed and also any score where either side reaches at least three first-half goals.

3. **İddaa — Ev Sahibi / Deplasman Her İki Yarıda da Gol Atar**
   https://www.iddaa.com/yardim/futbol/detay/ev-sahibi-her-iki-yarida-da-gol-atar-35341
   https://www.iddaa.com/yardim/futbol/detay/deplasman-her-iki-yarida-da-gol-atar-35342
   - These are team-specific: the named team must score in both the first and second half.
   - This is not the same as both teams scoring in both halves.

4. **Bilyoner — Futbol Bahisleri**
   https://yardim.bilyoner.com/hc/tr/articles/14820679057937-Futbol-Bahisleri
   - First-half result and second-half result each have 1 / 0 / 2 outcomes.
   - First-half/full-time is a nine-outcome combined market.
   - Bilyoner writes draw as 0 in examples; Tahminsel's internal canonical draw token is X.
   - First-half 1.5 goals: under wins at 0–1 total goals; over wins at 2 or more.

5. **Bilyoner — İlk Yarı / Maç Sonucu**
   https://yardim.bilyoner.com/hc/tr/articles/22942299548049-%C4%B0lk-Yar%C4%B1-Ma%C3%A7-Sonucu
   - Explicitly describes all nine HFT outcomes and their meanings.

6. **İddaa — official football help catalogue**
   https://www.iddaa.com/yardim/futbol
   - Lists first-half BTTS, second-half BTTS, first-half score, HFT, both-halves over, corners, cards, offsides, shots, throw-ins, and many other market families.

7. **Official İddaa game rules PDF**
   https://sc.nesine.com/10911828458/www/docs/Iddaa_Oyun_Kurallari.pdf
   - Rule (5) describes HFT and excludes extra time.
   - Rule (21) describes BTTS for first half, second half, or full match. This reviewed version says own goals count for BTTS.
   - Rule (22) describes total-goals lines/ranges with period/team scope.
   - Market-specific postponement and settlement clauses must not be generalized.

8. **Nesine — football catalogue**
   https://www.nesine.com/iddaa/futbol
   - Catalogue evidence only; not a complete rulebook.

## Canonical modeling decisions

- Internal draw outcome is X; operator adapters may map 0 to X only for a verified result field.
- HFT canonical selections: 1-1, 1-X, 1-2, X-1, X-X, X-2, 2-1, 2-X, 2-2.
- First-half result + first-half BTTS is a separate six-outcome market.
- “First-half score / Other” is separate from HFT. The exact listed-score set must come from the bookmaker feed; Other includes unlisted scores and scores where either side reaches 3+ in the first half, per the reviewed iddaa help page.
- Team-to-score-in-both-halves markets are team-specific. Do not mislabel them as “both teams score in both halves”.
- A general “both teams score in both halves” condition means each team scores in each half; this is a distinct compound condition and must not be inferred from full-match BTTS.
- Period scope, event scope, result basis, own-goal treatment, and extra-time treatment must be explicit.
- Own-goal treatment is operator/rule-version-specific. The reviewed İddaa rule PDF says own goals count for BTTS.
- “+6 goals” cannot be inferred from its label alone; verify the exact feed market and rule.
- A display label is not a settlement rule. Preserve evidence URL, operator, check time, rule version, and verification status.

## Remaining verification work

- Exact raw feed market/selection labels for Nesine, İddaa, Bilyoner, Oley, and Misli.
- Detailed operator-specific settlement differences and void rules.
- Official Oley and Misli rules documentation.
- Exact definitions and settlement examples for the priority markets: first-half BTTS; first-half Other; both teams scoring in both halves; first-half goals 1 & 2; +6 goals.
- Automated examples for wins, losses, voids, postponements, abandoned matches, own goals, and extra time.

Prediction engines must reject any mapping marked unverified or conflicted.
