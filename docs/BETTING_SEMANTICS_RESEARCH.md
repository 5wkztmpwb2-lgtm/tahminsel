# Betting semantics research log

Research date: 2026-12-04

This file records source-backed findings. It is not a complete rulebook. A market remains non-production until the exact operator wording, settlement conditions, void rules, and raw feed labels have been checked.

## Official sources reviewed

1. Bilyoner — “Futbol Bahisleri Nelerdir?”
   https://yardim.bilyoner.com/hc/tr/articles/14820679057937-Futbol-Bahisleri-Nelerdir
   Findings:
   - Defines match result as the 90-minute result.
   - Defines total-goals over/under by the selected line.
   - Defines BTTS as both teams scoring / at least one team not scoring.
   - Defines first-half result and second-half result.
   - Defines first-half/full-time as a nine-outcome combination; its displayed draw code is 0 (for example 1/0), not X.
   - Provides additional player-market participation and settlement conditions. Those must be stored per market rather than generalized.

2. iddaa.com — football help pages
   https://www.iddaa.com/yardim/futbol
   https://www.iddaa.com/yardim/futbol/detay/ilk-yari-sonucu-ve-alti-ustu-7447
   Findings:
   - The market catalogue includes first-half BTTS, second-half BTTS, half-time/full-time, first-half score, corners, cards, offsides, shots, throw-ins and other markets.
   - A combined first-half result + first-half goals market requires both component predictions to succeed, according to its help explanation.

3. Nesine — football betting catalogue
   https://www.nesine.com/iddaa/futbol
   Findings:
   - Public catalogue lists match result, handicap, double chance, total goals, BTTS, first-half/full-time, first-half/double-chance and additional market families.
   - This catalogue is evidence of market availability, not sufficient evidence for every settlement condition.

4. Official İddaa game rules PDF hosted by Nesine
   https://cdnsc.nesine.com/10847526127/www/docs/Iddaa_Oyun_Kurallari.pdf
   Findings:
   - Football market definitions include match result, first-half result, second-half result, half-time/full-time, double chance, BTTS, and more.
   - The rulebook distinguishes normal time, added time, extra time, and penalty shootouts by market; these distinctions must be represented explicitly.
   - BTTS can be scoped to first half, second half, full match, or a specified period. Own goals are excluded for the cited BTTS rule.
   - Double chance outcomes are explicitly defined as 1-or-0, 0-or-2, and 1-or-2.

5. Bilyoner — “Yeni Bahis Marketleri”
   https://yardim.bilyoner.com/hc/tr/articles/20499263696017-Yeni-Bahis-Marketleri
   Findings:
   - Confirms the catalogue continues to expand; market discovery must be dynamic and not limited to a fixed small list.

## Implementation decisions

- Canonical draw outcome is represented internally as `X`; source adapters may map the operator's `0` label to it only when the specific market and operator are verified.
- Half-time/full-time has nine canonical combinations: 1/1, 1/X, 1/2, X/1, X/X, X/2, 2/1, 2/X, 2/2.
- A market's display label is not its settlement rule. Each mapping must carry source evidence and a verification status.
- Normal time, added time, extra time, penalty shootouts, own-goal handling, abandoned/postponed-match handling, and player participation conditions are market-specific dimensions.
- Do not infer “both halves BTTS” from ordinary full-match BTTS. They are separate conditions.
- Do not infer the exact meaning of “+6 goals” from the display label alone; verify whether it means 6+, a strict over line, or a named total-goals band in the relevant operator feed and rules.

## Still unverified / work remaining

- Exact raw market and selection labels for Nesine, İddaa, Bilyoner, Oley, and Misli feeds.
- Operator-specific settlement differences and any special market terms.
- Oley and Misli primary rule documentation.
- The exact settlement definition of the user's priority markets: first-half BTTS, first-half other score, both halves BTTS, first-half goal 1 & 2, and +6 goals.
- Automated examples for wins, losses, voids, postponements, abandoned matches, own goals, and extra time.

No prediction engine may consume a market mapping while its status is `unverified` or `conflicted`.
