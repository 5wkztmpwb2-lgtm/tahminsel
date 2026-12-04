# Betting semantics research log
Research checked: 2026-12-04. This is a catalogue and rule research register, not proof that every operator's live feed has been mapped. All entries remain non-production until the operator-specific raw labels and full settlement rules are evidenced.

## Official source findings
- Bilyoner football rules/help: https://yardim.bilyoner.com/hc/tr/articles/14820679057937-Futbol-Bahisleri-Nelerdir
  - Corner count excludes awarded-but-not-taken corners; a retaken corner counts once. Lists full-match and first-half corner bands, totals and team-most-corners markets.
  - Player markets include player card, goal/assist, passes, fouls, shots, shots on target and offsides; participation/starting-XI and extra-time rules differ by market.
  - Card points: yellow=1, direct red=2, second-yellow red=3 total points with the second yellow not counted separately; non-playing personnel and post-match cards excluded for relevant team card points markets.
  - Shot and shot-on-target are not interchangeable. A post or crossbar hit that is not a goal is not a shot on target in the cited definition.
- İddaa football catalogue: https://www.iddaa.com/yardim/futbol
  - Lists match result, double chance, first-half result, HFT, first-half score, goals, corners, cards, shots, offsides, throw-ins, goalkeeper saves, possession, fouls, passes and team-level markets.
- İddaa corner totals rules: https://www.iddaa.com/yardim/futbol/detay/korner-sayisi-a-u-263
  - Uses corners taken during 90 minutes plus referee-added time; awarded but untaken corners are excluded; a retaken corner counts once.
- İddaa player markets: https://www.iddaa.com/yardim/futbol/detay/oyuncu-bahisleri-17034
  - Player-specific markets have special starting-XI, participation, time-window and event-definition rules; these cannot be generalized from one player market to another.
- Misli match-specific markets and settlement help: https://www.misli.com/misli-yardim-webview/karsilasma_ozel_bahisleri
  - Team shots on target and team possession are measured within 90 minutes including added time; extra time and penalty shootouts are excluded for these listed markets.
  - Post-hit markets count only a ball that hits a goalpost/crossbar and returns into the field without scoring; a post hit resulting in a goal or going out is excluded.
  - VAR monitor market requires the referee to review a replay on the pitch-side monitor; a VAR check without monitor review is not the same event.
  - Weekly markets may be voided/settled at odds 1.00 when a covered match is postponed, cancelled, or not completed within the stated period; this rule is specific to the weekly market.
- Misli official football game plan: https://images.misli.com/OyunKurallari/Iddaa_Oyun_Kurallari.pdf
  - Provides the underlying official İddaa game plan. It does not by itself prove that every Misli feed label or special market is identical to another operator.
- Oley corporate/legal pages: https://www.oley.com/hakkimizda
  - Confirms Oley's operator identity and regulatory context only; this is not a football market settlement rulebook.
- Bilyoner new market catalogue: https://yardim.bilyoner.com/hc/tr/articles/20499263696017-Yeni-Bahis-Marketleri
  - Lists newer goalkeeper-save and VAR-review markets, showing the catalogue changes over time.
- Nesine football catalogue: https://www.nesine.com/iddaa/futbol
  - Catalogue presence only; not complete settlement evidence.
- Official İddaa rules PDF: https://cdnsc.nesine.com/10847526127/www/docs/Iddaa_Oyun_Kurallari.pdf
  - Rule-specific scope includes normal time, added time, extra time, penalties and own-goal treatment. Do not assume one rule applies to every market.



### Verified outcome definitions added in this review
- Official İddaa help defines “İlk Yarıda/İkinci Yarıda Karşılıklı Gol Olur” as two independent half-specific BTTS questions and explicitly documents all four combinations. “Evet/Evet” requires both teams to score in each half; the other combinations independently describe each half. This supports the existing four-outcome canonical market and its separate settlement helper. Evidence: https://www.iddaa.com/yardim/futbol/detay/ilk-yarida-ikinci-yarida-karsilikli-gol-olur-35346
- Bilyoner's official football help also distinguishes “İlk Yarı Sonucu ve İY Karşılıklı Gol” from “İlk Yarı Karşılıklı Gol” and describes the six-way combined market as first-half result plus whether both teams score in that half. This supports keeping the six-outcome first-half result + BTTS market separate from HFT. Evidence: https://yardim.bilyoner.com/hc/tr/articles/14820679057937-Futbol-Bahisleri-Nelerdir
- Bilyoner's official “Yeni Bahis Marketleri” help explicitly defines all nine HFT outcomes and states that 0 means a draw in this HFT market (e.g. 1/0, 0/1, 0/0). Therefore the existing 0-to-X HFT normalization is supported for this specific operator/market context; it must not be generalized to unrelated market labels. Evidence: https://yardim.bilyoner.com/hc/tr/articles/20499263696017-Yeni-Bahis-Marketleri
- Misli official game-plan notation uses 1/0/2 in result contexts and defines HFT as a combined first-half/full-time market. This verifies the rulebook convention, but does not prove that Misli raw feeds emit the same 1/0, 0/1, 0/0 selection strings. Misli zero aliases are therefore deliberately not normalized until a real source payload confirms the exact feed labels.
- Nesine's football catalogue lists “İlk Yarı Sonucu ve Karşılıklı Gol”, “İlk Yarı Karşılıklı Gol”, and home/away first-half goal totals as distinct markets. Catalogue presence does not establish the exact raw feed label or all settlement edge cases. Evidence: https://www.nesine.com/iddaa/futbol?code=906533

These references establish market meaning/catalogue definitions only. They do not verify the live feed's exact raw market/selection strings for every bookmaker, nor do they authorize cross-operator alias reuse.

## Statistic-provider schema findings (checked 2026-12-04)
- BSD Football API v2 documents the match statistics endpoint as `GET /api/v2/events/{id}/stats/`. The response example exposes full-time team blocks under `stats.home` / `stats.away` and period blocks under `stats.first_half.home/away` and `stats.second_half.home/away`.
- BSD explicitly names the full-time statistic keys `corner_kicks`, `total_shots`, and `shots_on_target`. An unavailable finished-match value is `null`, not zero; a live `null` can mean no event yet. Availability and completion state must be checked before settlement.
- BSD warns that aggregate `total_shots` and its shotmap are sourced from separate upstream feeds and may disagree. Its documented shotmap definition of shots on target is rows with `type` `goal` or `save`, excluding shootout attempts. Do not silently reconcile the two representations or count shootout attempts as normal-time shots. For a single shot count, BSD recommends shotmap after filtering shootout attempts; keep that as a distinct event-derived feed from the stats-bag aggregate.
- BSD's published OpenAPI schema resolves this: `EventStatsV2Schema.stats` references `_StatsByPeriodV2Schema`; `first_half` contains `home` and `away` `_SideStatsV2Schema` objects, whose nullable integer fields explicitly include `corner_kicks`, `total_shots`, and `shots_on_target`. The exact full-time and first-half paths are therefore schema-verified. Runtime values are still blocked if null/missing.
- SofaScore's published definition of shots on target differs in its event criteria: goals, goalkeeper saves, and last-line goal-preventing blocks qualify; ordinary blocks and direct woodwork hits do not. Source: https://sofascore.helpscoutdocs.com/article/62-football-statistics-definitions. This must remain a separate `definitionId` from BSD and bookmaker settlement definitions unless a rule-by-rule equivalence is proven.
- These provider documents describe statistic definitions and response shapes; they do not establish bookmaker settlement equivalence. Provider statistics may support analysis, but bookmaker result settlement must continue to use the bookmaker's own verified rulebook/feed.


### BSD shotmap event feed
- The documented `/events/{id}/stats/` response contains a separate `shotmap[]` event array. Each row carries side (`home`), minute (`min`), shot type (`goal`, `save`, `miss`, `block`, `post`), player id and optional xG/xGOT and pitch coordinates.
- For the BSD shotmap definition, `goal` and `save` count as shots on target; all five documented types count as shots. The docs state shoot-out attempts are excluded from this match shotmap.
- The new shotmap adapter keeps this as an event-derived feed with its own `definitionId`; it does not silently merge the shotmap count with the independent `stats.home/away` aggregate. BSD has documented cases where those two feeds disagree.
- The response example does not provide a stable unique shot identifier. The adapter preserves source-array ordinal only as a local reference, not as a cross-refresh event ID. Do not use it for event-level de-duplication or player settlement without a stable provider event ID.
- Minute is retained as published; the adapter does not infer half or regulation/extra-time period from minute alone. Half-specific shot markets remain unavailable from this adapter until an explicit period field/source rule is verified.
- Evidence: https://sports.bzzoiro.com/docs/football/events/ and https://sports.bzzoiro.com/support/217/

## Canonical modeling rules
- Internal draw outcome is X. Map source 0 to X only within a verified result market.
- HFT is nine distinct combinations. First-half result + first-half BTTS is a different six-outcome market.
- First-half exact score/Other, half-specific totals, second-half BTTS, combined first-half/second-half BTTS (four outcomes: Hayır/Hayır, Evet/Hayır, Evet/Evet, Hayır/Evet), both-halves BTTS, and team-to-score-in-both-halves are separate markets.
- Bilyoner documents the four-outcome “İlk Yarıda/İkinci Yarıda Karşılıklı Gol Olur” market. The “Evet/Evet” option means both teams score in both halves; this must not be collapsed into a generic full-match BTTS market. Source: https://yardim.bilyoner.com/hc/tr/articles/14820679057937-Futbol-Bahisleri-Nelerdir.
- Corners awarded and corners taken differ. A retaken corner counts once in the cited rules.
- Cards need a typed event model (yellow, direct red, second-yellow red) and separate count/points settlement.
- Shots, shots on target, goalkeeper saves, offsides, fouls, passes, throw-ins and possession are separate statistical event families.
- Player markets require per-market participation, starting-XI, time-window, extra-time, own-goal, and event-definition metadata.
- Asian quarter lines are excluded from the user-required European line catalogue; never silently convert a quarter line to a half line.
- Total goals range is a four-way market: 0–1, 2–3, 4–5, 6+. Six goals belongs to 6+; this is not an over-6.5 or over-6 selection. Source evidence: https://www.iddaa.com/yardim/futbol/detay/toplam-gol-sayisi-241 and Bilyoner football rules https://yardim.bilyoner.com/hc/tr/articles/14820679057937-Futbol-Bahisleri-Nelerdir.
- The user supplied the definition for “İlk Yarı Gol Var 1 & 2”: it is modeled as the six-outcome first-half result + first-half BTTS market (1/X/2 × Var/Yok). The draw is canonicalized to X internally; source 0 is converted only in this result-market context. The duplicate unresolved placeholder was removed from the catalogue. Exact operator feed labels still require bookmaker-specific evidence before production mapping.
- Source mapping is exact-match and bookmaker-scoped; no fuzzy aliases or cross-operator label leakage. Unverified labels fail closed.

## Unverified
- Oley's exact feed labels, product-to-rulebook scope and settlement payloads; Misli exact raw feed labels and settlement payloads.
- Exact raw market/selection labels for all five operators and the actual live feed adapters.
- Operator-specific settlement edge cases (postponed, abandoned, void, extra time, own goals, player not starting, VAR corrections).
- Priority markets' exact operator meanings and available lines.
No prediction engine may consume a mapping marked unverified or conflicted.


### BSD commentary event feed
- `GET /api/v2/events/{id}/commentary/` publishes stable line IDs and documented event types including `yellow_card`, `second_yellow_card`, `red_card`, `corner`, `offside`, and shot events.
- Corner and offside lines require `has_play_by_play: true`. Without play-by-play coverage, corners must remain unavailable; a missing corner line is not proof of zero.
- Commentary documents card lines even without play-by-play coverage, but the published commentary field list does not guarantee a `rescinded` flag. Therefore the adapter preserves card timeline events but reports card counts as unknown unless every card line explicitly carries rescinded metadata. The incidents endpoint separately documents `rescinded: true`; a dedicated incidents adapter is still required before card counts can be considered fully verified.
- Stable commentary IDs are used for refresh de-duplication. Duplicate IDs with conflicting event data block normalization.
- These are BSD analysis events and do not replace bookmaker-specific card/corner settlement definitions.
- Evidence: https://sports.bzzoiro.com/docs/football/events/


### BSD incidents: authoritative card timeline
- Use `GET /api/v2/events/{id}/incidents/` for cards, not commentary. BSD documents seven incident types; the card type is generic and may carry `rescinded: true` when overturned.
- Keep overturned cards in the audit timeline, but exclude them from active card totals. If any card row lacks an explicit rescinded boolean, or the fetched incident set is incomplete, active card totals remain unknown.
- BSD documentation does not establish a stable incident ID or a validated yellow/red subtype in the incidents schema excerpt. The adapter therefore preserves an optional ID but does not infer card colour or invent stable identifiers.
- Commentary remains the corner/shot/offside play-by-play source. Its card count is intentionally unavailable; the incidents adapter owns active-card counting.
- The adapter's generic active-card total is an analysis count, not a bookmaker-specific settlement result.
- Evidence: https://sports.bzzoiro.com/docs/football/events/


## Misli official football rulebook — additional scoped findings (checked 2026-12-04)
- Misli's published official game rules define match result and first-half result separately. Match result is based on normal time; extra time and penalty shootouts are excluded unless the programme explicitly offers a separate extra-time/penalty market. First-half result includes referee-added time.
- The second-half result is evaluated independently of the first-half score. The canonical model must therefore treat second-half result as a period-only outcome, not as the full-time score minus an inferred half-time score unless both source scores are complete and consistent.
- Misli's official rules describe HFT as the combination of the first-half result and match result. The rulebook's notation uses 1 / 0 / 2 in result descriptions, where 0 is the draw in this explicitly defined result context. This is evidence for Misli's official rulebook semantics, but it does not prove that every Misli live-feed raw selection label uses the same spelling or separators; exact feed aliases remain unverified until sampled from the feed.
- Misli's official football rulebook describes BTTS for first half, second half, full match or a quarter, and explicitly excludes own goals for this market. This is a bookmaker-specific settlement distinction and must not be silently applied to another operator's BTTS market.
- The official rulebook also defines first-half/second-half and full-time double chance, draw-no-bet/refund, clean-sheet wins, and highest-scoring half as distinct markets. These must not be collapsed into match-result or HFT aliases.
- Sources: https://www.misli.com/oyun_kurallari.pdf (football rules, including match result, first-half result, second-half result, HFT and BTTS); https://www.misli.com/misli-yardim-webview/karsilasma_ozel_bahisleri (Misli-specific special markets and their 90-minute/added-time scope).
- These findings are rulebook-level evidence only. The exact Misli feed market names, selection labels, settlement payloads, and version currently used by the app remain to be captured and verified. Do not enable production mappings from these findings alone.


## Correction — Misli BTTS own-goal rule (2026-12-04)
- Correction to the earlier note above: the Misli-hosted official İddaa game-plan PDF explicitly states under football “Her İki Takımın Gol Atması (Karşılıklı Gol)” that own goals count for BTTS (PDF page 11, clause 17(a)). Therefore the earlier statement that Misli BTTS excludes own goals was incorrect and is withdrawn.
- The same official PDF distinguishes player-scorer markets: own goals are excluded from ordinary first/last/any player scorer settlement unless the market is explicitly an own-goal market. This player-market exception must not be generalized to team-level BTTS.
- The rulebook defines first-half result, second-half result (first-half score excluded), and first-half/match-result as separate markets. It also defines HFT as the combined first-half and match result; the exact operator feed aliases and separators remain unverified.
- The official game plan is published on Misli's own rules page/PDF: https://images.misli.com/OyunKurallari/Iddaa_Oyun_Kurallari.pdf. Relevant clauses: football match/half/HFT at PDF page 7; BTTS and own-goal treatment at PDF page 11; corner counting at PDF page 12.
- This replaces the earlier incorrect Misli BTTS own-goal exclusion note. No production feed mapping should be inferred from a rulebook alone.


## Nesine / İddaa official football rulebook findings (checked 2026-12-04)
- The official İddaa game plan hosted by Nesine defines match result as normal time only, excluding extra time and penalties unless the programme explicitly says otherwise. First-half result includes referee-added time; second-half result is settled on the second-half score alone and explicitly ignores the first-half result.
- First-half / match-result is a distinct combined market using the official first-half and match results. This supports the canonical separation already modeled; it does not establish the actual raw feed strings or selection delimiters.
- The rulebook defines BTTS for first half, second half or full match and explicitly says own goals count. This is directly relevant to Nesine/İddaa rulebook semantics and differs from player-goalscorer markets, where own goals have separate exclusions.
- Corner totals count corners actually taken, not awarded-but-unused corners; a retaken corner counts once. This is an important settlement rule for the corner event model.
- Official source: https://sc.nesine.com/10911828458/www/docs/Iddaa_Oyun_Kurallari.pdf (football clauses 2–5, 21, 22 and corner clauses 22–28). Nesine's catalogue confirms market availability, including first-half result + BTTS, first-half BTTS and first-half result and goals as distinct offerings: https://www.nesine.com/iddaa/futbol.
- This evidence supports the official İddaa game-plan semantics surfaced through Nesine. It does not prove that Nesine's proprietary odds feed uses identical raw market labels, aliases or every special-market settlement; capture and verify those separately.
- Oley's official public contract points to Spor Toto rules for offered games; see the later Oley-specific rule-source section. This does not verify exact Oley feed labels or proprietary settlement payloads.


## Oley official contract and rule-source boundary (checked 2026-12-04)
- Oley's published membership agreement, clause 5.2.2, states that games offered through Oley are subject to the game rules set by Spor Toto Teşkilat Başkanlığı (and, where relevant, TJK / Milli Piyango); changes to those rules also apply. This is evidence that Oley points users to the official governing rules, not a standalone Oley-specific settlement table.
- Source: https://www.oley.com/sozlesmeler/uyelik-sozlesmesi (clause 5.2.2). Oley's football betting page confirms the football programme is offered: https://www.oley.com/iddaa/futbol.
- Accordingly, the published Spor Toto / İddaa football plan is a relevant baseline for Oley's fixed-odds İddaa products, subject to the exact programme/market instructions. This still does not verify Oley's proprietary feed raw labels, aliases, special market scope, or whether a given listing is an İddaa fixed-odds product.
- No Oley raw market/selection strings were captured in this research pass. Keep Oley mappings unverified until exact live/pre-match feed payloads are recorded and checked against the applicable programme rules.


## Postponement, abandonment and void settlement evidence (checked 2026-12-04)
- Nesine-hosted official İddaa football plan, general football clauses: a match postponed/cancelled and not played within the next calendar day (local time of the match country) is void at odds 1.00. A started match interrupted and not resumed within that same defined window is also void at 1.00, except selections whose outcomes were already irrevocably determined at interruption. If the match is restarted from the beginning, the interrupted fixture's bets are evaluated against the score at interruption; the restarted match is not used. Source: https://sc.nesine.com/10911828458/www/docs/Iddaa_Oyun_Kurallari.pdf (football clauses 20–22; see also the official rulebook search extract).
- Bilyoner's help article confirms the same fixed-odds İddaa calendar-day rule and clarifies that “one calendar day” is not a rolling 24 hours: it ends at 00:00 at the end of the day following the originally scheduled match date, in the match country's local time. It also describes the irrevocably determined selection exception for interrupted matches. Source: https://yardim.bilyoner.com/hc/tr/articles/13884746983569-Ma%C3%A7-%C4%B0ptal-Olur-Veya-Ertelenirse-Kuponum-Nas%C4%B1l-De%C4%9Ferlendirilir
- Bilyoner separately documents player-goalscorer handling when a match is interrupted: if goals have already been scored and the remaining match is not completed within the applicable next-calendar-day window, scorer selections for players who scored are eligible to win while other player selections are void at 1.00; if no goal was scored before interruption, those player-market selections are void. This is a player-market-specific exception, not a general match-market rule. Source: https://yardim.bilyoner.com/hc/tr/articles/14820679057937-Futbol-Bahisleri-Nelerdir
- Misli's special weekly markets have a separate rule: if any covered match is postponed, cancelled or not completed in the scheduled period, all unresolved weekly market selections are settled at odds 1.00. This rule is limited to those weekly markets and must not be generalized to ordinary single-match markets. Source: https://www.misli.com/misli-yardim-webview/karsilasma_ozel_bahisleri
- Oley's published agreement points to Spor Toto rules, but no Oley-specific settlement wording or raw settlement payload was verified in this review. Do not automatically enable Oley settlement mapping based solely on the İddaa/Bilyoner evidence.
- Implementation boundary: settlement must be evaluated per operator × market family × event state. Store the scheduled match date and match-country timezone; do not calculate the one-calendar-day deadline as 24 hours. A selection is “irrevocably determined” only when its outcome cannot change if the match later resumes. If source event status, timezone, market family, or determination state is missing, settlement remains unknown/blocked rather than guessed.
- These findings improve rulebook coverage but do not complete operator-specific settlement verification. Live settlement payloads, exact provider event statuses, and special-market exceptions still need independent evidence and tests.


## Oley — Historical Spor Toto rule text (superseded by the current 26.11.2024 plan below)
- Oley's membership agreement clause 5.2.2 says games offered by Oley are subject to the game rules set by Spor Toto Teşkilat Başkanlığı. The official Spor Toto fixed-odds game plan's general rule 15 therefore provides a relevant governing baseline for Oley fixed-odds İddaa products, rather than an Oley-invented or independently authored rule.
- Rule 15(1): if an interrupted match is restarted from the beginning, the original bets are evaluated against the score at interruption; the restarted fixture is not used.
- Rule 15(2): if a match is cancelled/postponed and is not played within the next calendar day after the officially scheduled date (match-country local time), or the home/away designation or opponents change after publication, bets are void at odds 1.00.
- Rule 15(3)–(4): for an interruption not resumed through the scheduled normal end within that next-calendar-day window, unresolved selections are void at 1.00, while selections already irrevocably determined at interruption are excepted. After the second half has begun, the rule expressly settles match result, double chance, half-time/full-time and handicap match result using the score at interruption; other unresolved markets remain subject to the void rule.
- Rule 15(5): official Risk Management Centre results are final for settlement; the programme may specify cases where extra time, golden goal or a penalty kick result is relevant. Do not infer extra-time inclusion for ordinary 90-minute markets.
- Official sources: Oley membership agreement clause 5.2.2, https://www.oley.com/sozlesmeler/uyelik-sozlesmesi ; Spor Toto official fixed-odds game plan, general rule 15, https://www.sportoto.gov.tr/sabit-ihtimalli-oyun-plani.pdf (PDF page 7); Bilyoner's explanatory calendar-day clarification, https://yardim.bilyoner.com/hc/tr/articles/13884746983569-Ma%C3%A7-%C4%B0ptal-Olur-Veya-Ertelenirse-Kuponum-Nas%C4%B1l-De%C4%9Ferlendirilir.
- Scope guard: apply this baseline only after the event is confirmed to be an Oley fixed-odds product governed by the cited Spor Toto rules and no programme-specific exception overrides it. This does not verify Oley's raw market labels, proprietary feed schema, per-market settlement payload, or that every product displayed by Oley has identical scope. Keep feed mapping and settlement integration blocked until those are captured and tested.


### Oley fixed-odds settlement policy implementation boundary (2026-12-04)
- Added `src/domain/bets/oley-settlement-policy.ts` as a pure decision layer for postponed, cancelled, interrupted, resumed, restarted-from-beginning and completed events.
- The policy refuses to run unless the product is explicitly confirmed as an Oley fixed-odds İddaa product. This prevents applying Spor Toto rule 15 to an Oley listing whose programme scope is unknown or different.
- The next-calendar-day deadline is evaluated using the scheduled match date and the match-country IANA timezone. It is not represented as a rolling 24-hour duration.
- Interrupted selections may settle at the interruption only when marked irrevocably determined. After the next-calendar-day window expires, second-half match-result / HFT family selections use the interruption score; unresolved other selections are void at 1.00.
- A match restarted from the beginning follows a distinct interruption-score settlement path. Resumed matches wait for official completion; completed matches return to the normal result-settlement path.
- This module decides the settlement route only. It does not invent scores, calculate a winning selection, or replace official event/settlement data. Missing product scope, invalid date/timezone or unsupported state blocks settlement.
- Focused tests cover product-scope gating, the local calendar-day boundary, timezone conversion, irrevocably determined selections, second-half result-market exception, restart/resume/completion and invalid inputs.
- This is an initial Oley fixed-odds rule-15 implementation, not proof of a live Oley settlement integration. Production activation still requires captured Oley feed/product identity and official settlement payload evidence.


## Misli weekly special-market settlement scope (checked 2026-12-04)
- Misli's published “Karşılaşma Özel Bahisleri” help page says weekly markets cover all fixtures in the relevant league/tournament week and are settled after all covered fixtures are completed.
- If at least one covered fixture is postponed, cancelled or not completed within its scheduled period, all selections/markets whose outcomes are not yet determined are settled at odds 1.00.
- Extra time and penalty shoot-outs are excluded for these weekly markets.
- This is a special weekly-market rule only. It must not be applied to ordinary Misli single-match markets or to another operator's products.
- Implementation: `src/domain/bets/misli-weekly-settlement-policy.ts` requires explicit confirmation of `confirmed_weekly_special` product scope. It distinguishes completed fixtures, postponed/cancelled/not-completed fixtures, already-determined selections, unresolved selections and unknown finality. Unknown scope/finality blocks settlement.
- Source: Misli Help, “Karşılaşma Özel Bahisleri”, https://www.misli.com/misli-yardim-webview/karsilasma_ozel_bahisleri.
- The helper decides the settlement route only. It does not determine the market winner, infer whether a selection is final, or replace the official settlement feed. Exact weekly market feed identity and settlement payloads remain unverified.

## Bilyoner interrupted-match settlement wording — operator verification boundary (checked 2026-12-04)
- Bilyoner's help page “Maç İptal Olur Veya Ertelenirse Kuponum Nasıl Değerlendirilir?” says postponed/cancelled matches are governed by the fixed-odds game rules; a match not played within the next calendar day (match-country local time) is void at 1.00. It defines the window as the end of the next calendar day, not a rolling 24 hours.
- For interrupted matches, the page says that if the match is not played within the next calendar day, all bets are void at 1.00 except bets whose outcome was already determined at interruption; its explanation applies irrespective of whether interruption was in the first or second half.
- The same page says a fixture restarted from the beginning is evaluated using the score at interruption, not the restarted match.
- Bilyoner's help wording aligns with the current 26.11.2024 Spor Toto plan's general rules 11(19)–(21): it does not create a second-half market exception. The older PDF version previously consulted contained different wording and is superseded for this implementation.
- Source: Bilyoner Help, https://yardim.bilyoner.com/hc/tr/articles/13884746983569-Ma%C3%A7-%C4%B0ptal-Olur-Veya-Ertelenirse-Kuponum-Nas%C4%B1l-De%C4%9Ferlendirilir.
- Bilyoner's football-market help page separately defines player and match markets, but does not by itself verify the settlement payload or raw feed labels. Keep those unverified.


## Superseding correction — current Spor Toto fixed-odds plan (checked 2026-12-04)
- A newer/current official Spor Toto source was located through Bilyoner's own “İddaa Oyun Kuralları Nelerdir?” help page. That Bilyoner page explicitly links to Spor Toto's official “Sabit İhtimalli Bahis Oyunları (İddaa) Oyun Planı”, dated 26.11.2024: https://www.sportoto.gov.tr/document/pdf2.pdf.
- Current plan general rule 11(19): if a match is interrupted and later restarted from the beginning, the original bets are evaluated using the score at interruption; the restarted fixture does not replace the original.
- Current plan general rule 11(20): a postponed/cancelled match not played within the next calendar day after its scheduled date is void at 1.00.
- Current plan general rule 11(21): an interrupted match not played within that next-calendar-day window is void at 1.00 except selections whose outcome was already determined at interruption. The plan defines determined as a result that cannot be reversed even if the match resumes and finishes.
- The current official plan does **not** include the second-half-started match-result/double-chance/HFT/handicap exception described in the older PDF version previously consulted. The earlier Oley implementation and notes that included this exception are superseded by this current official source.
- Bilyoner's own help article mirrors the current general-rule wording and explicitly clarifies that the next-calendar-day window is not 24 hours: https://yardim.bilyoner.com/hc/tr/articles/13884746983569-Ma%C3%A7-%C4%B0ptal-Olur-Veya-Ertelenirse-Kuponum-Nas%C4%B1l-De%C4%9Ferlendirilir.
- Oley's membership agreement clause 5.2.2 points its offered games to Spor Toto rules. Accordingly, the current plan is the governing baseline for confirmed Oley fixed-odds İddaa products, subject to any programme-specific instruction.
- Corrective implementation: `src/domain/bets/oley-settlement-policy.ts` now exposes a shared `decideSportotoFixedOddsSettlement` core with explicit Oley, Bilyoner, Nesine and direct İddaa wrappers. It no longer grants a second-half result-market exception. After the deadline, only explicitly irrevocably-determined selections settle; explicitly unresolved selections void at 1.00; unknown finality is blocked pending official settlement evidence. The calendar-day timezone logic and product-scope guard remain.
- Official sources: Spor Toto current game plan, https://www.sportoto.gov.tr/document/pdf2.pdf (general rules 11(19)–(21), PDF pages 5–6); Bilyoner rule-help page, https://yardim.bilyoner.com/hc/tr/articles/13883753355793-%C4%B0ddaa-Oyun-Kurallar%C4%B1-Nelerdir; Bilyoner postponement/interruption help, https://yardim.bilyoner.com/hc/tr/articles/13884746983569-Ma%C3%A7-%C4%B0ptal-Olur-Veya-Ertelenirse-Kuponum-Nas%C4%B1l-De%C4%9Ferlendirilir.


## Misli ordinary fixed-odds settlement baseline
- Misli also publishes a hosted copy of the “Sabit İhtimalli Bahis Oyunları (İddaa) Oyun Planı” at https://www.misli.com/oyun_kurallari.pdf. Its general rules 11(19)–(21) match the current Spor Toto baseline for restart-from-beginning, postponed/cancelled fixtures and interrupted fixtures.
- Ordinary Misli fixed-odds İddaa products can therefore use the shared Spor Toto settlement core only after product scope is confirmed. The separate Misli weekly special-market policy remains distinct and must take precedence only for confirmed weekly special products.
- Implementation entry point: `decideMisliFixedOddsSettlement`; weekly special entry point: `decideMisliWeeklySettlement`.
- Source: https://www.misli.com/oyun_kurallari.pdf (general rules 11(19)–(21), football market definitions in article 14).


## Football player-market eligibility — iddaa and Bilyoner (checked 2026-12-04)
- Official iddaa Help Center's football player-market page says ordinary pre-match player markets such as scorer, cards, assists, shots, passes, tackles and player specials generally require the selected player to start in the first XI; otherwise the selection is void at 1.00.
- The same iddaa page gives specific chronology conditions for first/last scorer: a first-scorer selection is void if the player did not appear or entered only after the first goal; a last-scorer selection is void if the player did not appear or was substituted off before the final goal. These are not interchangeable with the ordinary first-XI rule.
- For live iddaa player markets, the help page says the player must appear in the match; it does not impose the pre-match starting-XI condition. Players who have not appeared yet remain pending while the match is live; if they never appear, the selection is void at 1.00.
- Bilyoner's current football-bets help page (updated 04 Nov 2026) similarly distinguishes pre-match and live player markets. It says pre-match player specials generally require first-XI status, while the documented live versions accept players regardless of whether they started, subject to the player actually appearing. It separately describes first/last scorer, scorer, cards, assists, passes, tackles and other player markets.
- Implementation: `src/domain/bets/player-market-eligibility.ts` is a strict eligibility gate for confirmed iddaa/Bilyoner football player-market products only. It distinguishes pre-match vs live, starting XI vs substitute participation, no appearance, first-goal participation and on-field status for the last goal. Unknown player participation or missing event chronology is blocked/pending, never guessed.
- This module does not settle the statistical outcome (goals, cards, assists, passes, shots, etc.), does not infer official event chronology, and does not model the market-specific 90-minute vs 120-minute/extra-time period yet. Those need separate market-definition rules.
- Nesine, Oley and Misli player-market eligibility is deliberately blocked until their own current operator terms are verified; the shared fixed-odds match settlement rules do not prove player-market terms.
- Sources:
  - iddaa Help Center, “Oyuncu Bahisleri”: https://www.iddaa.com/yardim/futbol/detay/oyuncu-bahisleri-17034
  - Bilyoner Help, “Futbol Bahisleri Nelerdir?” (updated 04 Nov 2026): https://yardim.bilyoner.com/hc/tr/articles/14820679057937-Futbol-Bahisleri-Nelerdir


## HFT source-specific verification update (checked 2026-12-04)
- Canonical meaning is now confirmed across the available official rule/catalogue material: HFT combines the first-half result with the match result. The left token is first-half outcome; the right token is match outcome. The nine outcomes are 1/1, 1/draw, 1/2, draw/1, draw/draw, draw/2, 2/1, 2/draw, 2/2.
- Bilyoner official Help, “İlk Yarı / Maç Sonucu”, explicitly lists the nine selections using 0 for draw and explains every combination. This is direct operator-facing evidence for Bilyoner's displayed labels (1/0, 0/1, 0/0, etc.): https://yardim.bilyoner.com/hc/tr/articles/22942299548049-%C4%B0lk-Yar%C4%B1-Ma%C3%A7-Sonucu
- Nesine's current football match bulletin visibly lists the HFT market with all nine selections using X (1/X, X/1, X/X, etc.). This is direct evidence for the public-facing Nesine bulletin notation, not proof of a private/API feed payload: https://www.nesine.com/iddaa/futbol?code=3349005
- İddaa's official game plan defines HFT as the combination of first-half and match result. The current official rulebook is available via Spor Toto: https://www.sportoto.gov.tr/document/pdf2.pdf. Bilyoner's public football catalogue also displays HFT with 0 for draw: https://yardim.bilyoner.com/hc/tr/articles/14820679057937-Futbol-Bahisleri-Nelerdir
- Misli's official fixed-odds game rules define HFT as the combination of first-half and match result and use 1/0/2 in result-rule descriptions, with 0 as draw. This verifies rulebook semantics, not the exact Misli odds-feed selection strings: https://www.misli.com/oyun_kurallari.pdf
- Oley's membership agreement points offered fixed-odds games to Spor Toto rules, so the current Spor Toto HFT rule is a relevant rule baseline only when the product is confirmed as an Oley fixed-odds İddaa product: https://www.oley.com/sozlesmeler/uyelik-sozlesmesi. No Oley HFT raw feed payload was captured.
- Important implementation boundary: the public-facing labels are not interchangeable evidence of raw feed serialization. Current evidence supports the market meaning and shows Bilyoner display notation 0 and Nesine display notation X. It does not yet prove the exact raw market/selection strings or payload version for all five bookmaker integrations. Keep registry mappings unverified until an actual bookmaker feed snapshot (with bookmaker, event ID, raw market name, raw selection name, timestamp and payload provenance) is captured and checked.
- Normalization policy: canonical internal draw ID remains X; render as 0 in the user-facing canonical Turkish labels. Accepting a 0 or X token in a syntax parser is not production authorization. Production capture remains exact-bookmaker + exact-raw-market + exact-raw-selection + verified-evidence gated.


## HFT nine-way definition — second official-source cross-check (2026-12-04)
- Bilyoner Help's current football-market article, crawled 2026-12-04, explicitly lists all nine “İlk Yarı / Maç Sonucu” options and identifies the market as first-half result combined with the 90-minute match result: https://yardim.bilyoner.com/hc/tr/articles/14820679057937-Futbol-Bahisleri-Nelerdir
- Bilyoner's official “Yeni Bahis Marketleri” page explicitly explains the meaning of each of the nine combinations, including 1/0 (home leads at half-time, match draw), 0/1, 0/0, 0/2, 2/1 and 2/0: https://yardim.bilyoner.com/hc/tr/articles/20499263696017-Yeni-Bahis-Marketleri
- The official İddaa game-rules PDF independently defines HFT as requiring both the first-half result and match result to be predicted; official risk-management results are the settlement authority: https://www.iddaa.com/dosyalar/bayimalzemeleri/iddaa-oyun-kurallari.pdf (football rule 5).
- The nine-way market meaning is therefore sufficiently evidenced for the canonical catalogue. The right-hand outcome is the official match result; it is not a second-half-only result. Normal-time settlement is the default unless the published programme explicitly specifies extra time/another scope.
- This cross-check does not provide the private live-feed serialization, bookmaker market IDs, or actual raw odds payload. Keep production feed mappings blocked until captured raw payload evidence is attached to each exact bookmaker + market + selection mapping.

## BSD odds-feed suitability boundary for bookmaker label verification (checked 2026-12-04)
- BSD is suitable as a football analytics / consensus-odds input, but its public event odds example is a consensus object with a fixed set of full-time keys (home win, draw, away win, selected goal totals and BTTS). It is not a raw operator market/selection snapshot and cannot prove the exact source label emitted by Nesine, İddaa, Bilyoner, Oley or Misli.
- BSD documents a separate per-bookmaker odds comparison grid, but says it requires the Football Unlimited entitlement; the ordinary event odds endpoint returns consensus prices. Even access to per-bookmaker prices would not, by itself, prove that the payload contains the original operator market IDs and labels.
- BSD support explicitly states that correct score, half-time/full-time, goalscorer, combo markets and some other markets are not available in its odds coverage, and that the service is not a betting-grade odds feed with market suspension guarantees or settlement corrections. Therefore BSD cannot be used as the missing HFT raw-feed evidence source.
- Implementation boundary: continue using BSD for supported match analytics, historical event data and supported odds fields, subject to coverage and entitlement checks. Do not generate bookmaker mapping-registry evidence from BSD consensus values. Keep HFT and unsupported markets quarantined until a true operator-specific feed payload or other provider contract exposes the exact bookmaker, event ID, raw market name/ID, raw selection name/ID, timestamp and payload provenance.
- Sources checked 2026-12-04:
  - BSD Events & live scores, including odds and odds-comparison endpoints: https://sports.bzzoiro.com/docs/football/events/
  - BSD support response on odds-market coverage and betting-grade limitations: https://sports.bzzoiro.com/support/442/
  - BSD football API overview and entitlement conventions: https://sports.bzzoiro.com/docs/football/
