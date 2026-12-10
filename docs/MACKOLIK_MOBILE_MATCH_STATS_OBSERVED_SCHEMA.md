# Maçkolik Mobile Match Statistics — Observed UI Inventory

Status: **UI labels observed from user-provided screenshots; machine-readable field mapping NOT verified.**

## Evidence scope

Inventory transcribed from three user-provided screenshots of the Maçkolik iOS match page:
- Match: Manchester City 5–3 Sunderland; half-time score 3–2.
- Selected tab: İstatistik; view: Maç.
- Period selector: Tümü / 1. Yarı / 2. Yarı.
- Scrollable statistics list and separate maç + plus shot-location visualization.

These screenshots establish that the labels and values are visible in the consumer app. They do not establish an API response shape, automated access permission, historical availability, or availability for every match.

## Visible fields and transcribed sample

Home = Manchester City; Away = Sunderland.

| UI label | Home | Away | Candidate type |
|---|---:|---:|---|
| Topla Oynama | 55% | 45% | percentage |
| Kat Edilen Mesafe (km) | 111.54 | 113.86 | decimal km |
| Gol Beklentisi (xG) | 2.82 | 3.57 | decimal xG |
| Duran Top Gol Beklentisi (xG) | 0.43 | 1.81 | decimal xG |
| Toplam Şut | 16 | 17 | integer count |
| İsabetli Şut | 6 | 9 | integer count |
| İsabetsiz Şut | 5 | 5 | integer count |
| Engellenen Şut | 5 | 3 | integer count |
| Direkten Dönen Şut | 0 | 2 | integer count |
| Kaçan Net Pozisyon | 2 | 5 | integer count |
| Rakip Ceza Sahasında Topla Buluşma | 30 | 27 | integer count |
| PPDA | 11.68 | 11.57 | decimal ratio |
| Kale Vuruşu | 6 | 9 | integer count |
| Korner | 6 | 5 | integer count |
| Ofsayt | 0 | 0 | integer count |
| Taç Atışı | 20 | 11 | integer count |
| Faul | 14 | 14 | integer count |
| Sarı Kart | 0 | 1 | integer count |
| İkinci Sarıdan Kırmızı Kart | 0 | 0 | integer count |
| Kırmızı Kart | 0 | 0 | integer count |

Topun Oyunda Kalma Süresi / Toplam Süre is shown as 53:05 / 100:19. This is a match-level duration pair; do not assign it to either team.

The maç + plus panel shows a home-team shot-location map with selectable categories: Tümü, Gol, İsabetli, İsabetsiz, Engellenen. The screenshot does not provide a structured event payload or a complete event list.

## Period and event dimensions

The app visibly offers Tümü, 1. Yarı and 2. Yarı, plus a minute-by-minute event timeline with goal icons and minute markers. These are UI capabilities only; do not assume every statistic has period-level values or that the timeline contains all shot events.

## Data-contract requirements before implementation

1. Keep source label, source match ID, canonical Tahminsel match ID, team IDs, competition, season, kickoff timestamp/timezone, capture timestamp, source URL and schema/version evidence separate.
2. Keep home and away values distinct. Keep match-level values such as ball-in-play time separate from team-level values.
3. Preserve decimals for xG, distance and PPDA. Do not coerce these into integer count metrics.
4. Preserve period (match, first_half, second_half) only when the source explicitly provides it. Never split full-match values proportionally.
5. Missing values remain missing; zero is valid only when the source explicitly displays zero.
6. Keep shot-location/event details as a separate event collection, not as aggregate shot counts.
7. Do not promote screenshot-transcribed observations to production-bot-eligible evidence. Current source-authority and automated-access gates remain unchanged.
8. No automated Maçkolik collection, hidden endpoint discovery, access-control bypass, or BSD fallback is authorized by this inventory.

## Next validation step

For a permitted ingestion route, obtain one real, documented structured record (or explicitly supported user export/share payload), verify its identity against the exact Nesine fixture, then write field-level mappings and tests. Until then, this is an observed UI inventory, not a provider schema.