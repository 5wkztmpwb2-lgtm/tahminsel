# Tahminsel Clean App Shell
Mobile-first interface prototype, using the existing Tahminsel SVG brand mark.

- Four sections: Matches, Prediction Bot, Coupons, System.
- Misli and flexible user-defined system coupon interface.
- No BSD or Supabase dependency in this app shell.
- No live fixtures, Maçkolik ingestion, Nesine odds, persistence, or automatic settlement are connected yet.
- Sample fixtures are illustrative only; analysis is explicitly held until verified data is available.

## Data-source boundaries

- Maçkolik is the sole intended provider for fixtures, team identities, kickoff times, live scores, results and match statistics. Its adapter remains disabled until a lawful, documented access method and field semantics are verified.
- Nesine is a separate intended provider for betting markets and odds only; it must never supply or overwrite match facts or statistics.
- No cross-provider match/statistics aggregation is permitted. Missing Maçkolik fields remain missing; the engine must not fill them from another provider.
- BSD may be evaluated as an optional source if needed; it is not enabled for production until access rights, response semantics, field ownership and match identity are verified. Never blend BSD match facts into the Maçkolik-only match-history domain or BSD odds into the Nesine-only odds domain.
- Research datasets are not production feeds.

- Historical match contract is provider-locked to Maçkolik. It preserves first-half, second-half and full-time data separately; missing values are not inferred.
- Accepted historical metrics are explicitly enumerated. Unknown metrics (including unverified fields such as xG) are quarantined until their source semantics are confirmed.
