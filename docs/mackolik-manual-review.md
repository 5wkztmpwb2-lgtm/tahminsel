# Maçkolik manual fixture review

Tahminsel does **not** collect Maçkolik data automatically. The crosswalk in
`data/mackolik-manual-crosswalk.json` is maintained one fixture at a time after
a person opens and checks the public Maçkolik match page.

## Match identity rules

A crosswalk row is eligible only when all of these are verified:

- The Nesine event ID belongs to the selected fixture (`providerEventIds.nesine`).
- Competition/league is the same.
- Home and away teams match in the same order.
- Kickoff matches within five minutes.
- The Maçkolik page URL and its unique page identifier are recorded.

A raw event ID from another provider must never activate a Nesine crosswalk.
Provider IDs are stored separately in `providerEventIds`; do not overwrite one
provider's `eventId` with another provider's ID.

## Crosswalk fields

Each manually checked row contains:

- `nesineEventId`: the Nesine event ID, as a string.
- `mackolikId`: the Maçkolik match-page identifier.
- `idType`: `url_slug` for current public match-page URL identifiers.
- `home`, `away`, `country`, `leagueName`, `leagueSlug`, `date`.
- `mackolikUrl`: the exact public match page checked.
- `manualVerified`: true only after checking the page.
- `statistics`: keep `available: false` until statistics for this exact
  match page have been independently checked and entered.

A current page URL slug is not necessarily the legacy numeric archive ID.
Keep the `idType` distinction; never invent or infer a numeric ID.

## Statistics integrity

Do not label data from ESPN, SofaScore, or another provider as Maçkolik data.
If a match page has no verified statistics, the review result must remain
`matched_without_statistics`. Do not estimate missing values or transfer
statistics from a similarly named fixture.

For an archived detail file, the review code checks that its Maçkolik ID and
fixture identity still match before using statistics. Ambiguous IDs, reversed
home/away order, league mismatches, and kickoff mismatches are rejected.

## Validation

Run:

```bash
node scripts/test-mackolik-match-review.js
node scripts/test-mackolik-fixtures.js
```

The canonical match identity GitHub Actions workflow runs both suites on
changes to the review and fixture adapter code.
