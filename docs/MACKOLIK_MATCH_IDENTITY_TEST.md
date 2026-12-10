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


## Product interaction requirement — user-triggered single-match fetch

The intended product behavior is **not background automation and not bulk crawling**.

1. The user selects/taps one fixture in Tahminsel.
2. Tahminsel resolves that fixture to exactly one Maçkolik match using the identity rules above.
3. Only after the tap, Tahminsel requests the selected match's permitted Maçkolik page/data.
4. The response is scoped to that single source match ID. No neighboring fixtures, league-wide lists, scheduled polling, or background collection are part of this flow.
5. The UI shows the retrieval state: `not_requested`, `loading`, `available`, `partial`, `unavailable`, or `identity_mismatch`.
6. On mismatch or denied access, stop and show the reason; never attach data to a different match.
7. Cache only the selected match's successfully retrieved, permitted response with retrieval timestamp and source provenance. A later user tap may refresh it.

Implementation constraint: use only a documented, permitted public page/export/interface. Do not reverse engineer hidden/private endpoints, reuse app sessions, or evade access controls. If the public page cannot be fetched from the app's runtime (for example due to CORS), that is a technical blocker to report—not permission to bypass it.

Acceptance test: tapping the Manchester City–Sunderland fixture sends one request for Maçkolik ID `4c25rlhvkcbs10hrimy0g04d0`, verifies the complete identity tuple, and returns only that match's available statistics. No request should occur before the user taps the fixture.


## Upcoming-fixture candidate for user-triggered pilot

Candidate discovered for a future single-match click test:
- Fixture: Manchester City (home) vs Chelsea (away)
- Scheduled date: 2026-12-12
- Maçkolik team fixture references:
  - Manchester City fixtures: https://www.mackolik.com/takim/manchester-city/ma%C3%A7lar/a3nyxabgsqlnqfkeg41m6tnpp
  - Chelsea fixtures: https://www.mackolik.com/takim/chelsea/ma%C3%A7lar/9q0arba2kbnywth8bkxlhgmdr
- Both indexed team fixture listings show the same 12 December pairing.

Official fixture cross-check (club source, checked 2026-12-10):
- Manchester City official fixture page confirms Saturday 12 December 2026, 17:30 GMT at Etihad Stadium: https://www.mancity.com/tickets/mens/man-city-v-chelsea-12-dec-2026
- This confirms the real-world fixture and kickoff only. It does **not** confirm the current Nesine event ID or a Maçkolik match-detail ID.

Pilot status: **candidate only; real-world fixture confirmed, but not yet confirmed in the current Nesine bulletin, no exact Maçkolik match-detail ID resolved, and no selected-match data request has succeeded**. Do not create a cross-provider identity link or claim data availability until the user selects the actual Nesine fixture and the exact Maçkolik match-detail page/ID is resolved. Do not create a cross-provider identity link or claim data availability until the user selects the actual Nesine fixture and the exact Maçkolik match-detail page/ID is resolved.
