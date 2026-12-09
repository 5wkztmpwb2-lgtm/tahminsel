# Open-Matchday CSV import

## Purpose

The Open-Matchday adapter accepts a CSV file that has already been obtained by an authorized process. It performs no network requests, scraping, or API calls. The adapter maps published result rows into the shared imported-archive contract for Data Pool QA and offline research.

Upstream project: https://github.com/oladeeayo/open-matchday

## Source restrictions and attribution

The upstream project describes its compilation as free for personal and academic use with attribution, and prohibits resale, sublicensing, and charging for access. Provider rights remain with the original providers. Before importing or retaining a dataset, check the upstream README, DISCLAIMER, source-provider terms, and the terms in force on the date of retrieval.

For a private Tahminsel installation, retain visible attribution to Open-Matchday and the source providers where required. Do not redistribute the raw dataset or turn it into a commercial feed. This adapter does not grant any rights beyond those granted by the source.

## Supported fields

Required CSV columns:
- `date` (date precision only; no kickoff time is invented)
- `home`, `away`
- `ft_home`, `ft_away`

Optional columns include:
- `ht_home`, `ht_away`
- `home_shots`, `away_shots`
- `home_shots_on_target`, `away_shots_on_target`
- `home_fouls`, `away_fouls`
- `home_corners`, `away_corners`
- `home_yellow`, `away_yellow`
- `home_red`, `away_red`
- `home_corners_1h`, `away_corners_1h`
- `home_corners_2h`, `away_corners_2h`

Only values present in the CSV are imported. Blank or invalid optional statistics are not replaced with zero. Team names must resolve through an exact, pre-verified normalized-name-to-team-ID map; no fuzzy matching is performed. Competition and season keys are mandatory explicit Tahminsel mappings; they are never parsed from the dataset name. The generated `date|home|away` key is marked `derived`, not provider-issued, and scoped by the dataset identity. It cannot be confused with an upstream provider match ID. Duplicate fixture identities and inconsistent half-time scores are rejected.

## Authority and production gate

All imported observations are marked `authority: "secondary"`. They are suitable for archive QA, exploratory analysis, and offline model research only. They do not satisfy the existing production bots' official-evidence requirements and must not be used to unlock market predictions or coupons without a separate source-authority review.

## Coverage warning

Coverage varies by competition and metric. The upstream dataset documentation reports that half-time scores and match statistics are present only for a subset of result rows. A blank field is unknown/missing, not zero. Check the per-competition coverage report before comparing samples or calculating team averages.
