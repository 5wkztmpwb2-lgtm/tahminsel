# Maçkolik Match Identity Pilot — Manchester City 5–3 Sunderland

Status: **identity reference captured; automated page ingestion not verified**.

## Source reference

- User-supplied public match URL: https://www.mackolik.com/mac/m/4c25rlhvkcbs10hrimy0g04d0/
- Maçkolik source match ID: `4c25rlhvkcbs10hrimy0g04d0`
- Home: Manchester City
- Away: Sunderland
- Full-time score: 5–3
- Half-time score: 3–2 (from user-provided Maçkolik screenshots)
- Competition: Premier League (third-party indexed player-match listing; must be confirmed against the Maçkolik match page before treating as authoritative)
- Kickoff: 2026-09-20 13:00 UTC (third-party indexed listing; must be confirmed against the Maçkolik match page before treating as authoritative)

## Identity safety rules

1. Treat the Maçkolik ID as a source-scoped identifier only. Never use it as Tahminsel's canonical match ID or as a Nesine ID.
2. Do not join records on team names or score alone.
3. A cross-source match link requires agreement on both teams, home/away orientation, competition, kickoff timestamp (with timezone), and a separately recorded source ID for each provider.
4. If any required identity field is missing or conflicts, mark the match `unmatched` and do not attach statistics.
5. Preserve the original URL and capture timestamp as provenance.
6. A successful match-page display in the iOS app does not prove that Tahminsel can fetch or parse the page.
7. No automated Maçkolik collection is enabled by this pilot. Do not probe hidden endpoints, reuse sessions, evade access controls, or fall back to BSD.

## Screenshot-observed statistics

The user's screenshots for this exact match show:
- Possession: 55%–45%
- Distance: 111.54–113.86 km
- xG: 2.82–3.57
- Set-piece xG: 0.43–1.81
- Shots: 16–17; on target: 6–9; off target: 5–5; blocked: 5–3
- Woodwork: 0–2; big chances missed: 2–5
- Touches in opposition box: 30–27; PPDA: 11.68–11.57
- Goal kicks: 6–9; corners: 6–5; offsides: 0–0; throw-ins: 20–11
- Fouls: 14–14; yellow cards: 0–1; second-yellow reds: 0–0; reds: 0–0
- Ball-in-play / total duration: 53:05 / 100:19 (match-level, not home/away)

These are screenshot-transcribed values, not a machine-readable provider payload. Keep them as manually reviewed secondary evidence only; do not mark them complete/official or feed them to production forecasts.

## Next technical acceptance checks

- Confirm the competition and kickoff from the Maçkolik page itself.
- Confirm that the page exposes a permitted, supported export/share representation usable by Tahminsel. If not, stop automated ingestion work; do not reverse engineer private interfaces.
- When a permitted structured record exists, test the source ID against the complete identity tuple before importing any statistic.
- Test decimals and units without coercion (xG, km, PPDA), team-side vs match-level scope, period-specific values only when explicitly present, and missing-vs-zero semantics.
- Keep shot-location events separate from aggregate shot totals.
