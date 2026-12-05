# Tahminsel Data Source Policy

## Goals
- Keep one canonical match, team, competition, season, player and statistic record.
- Prevent duplicate fixture ingestion and double-counted statistics.
- Keep BSD as the canonical fixture, kickoff and match-status source.
- Use Nesine as the primary bookmaker market/odds source. Bilyoner, Oley and Misli are disabled and must not be polled or used for new odds. iddaa.com remains a separately identified fallback only where explicitly enabled.
- Preserve each bookmaker as a separate observation; never merge or average provider odds.
- Add other providers only as field-scoped enrichment sources.
- Preserve provider provenance and raw payloads for audit and debugging.

## Canonical identity and matching
1. Resolve competitions by country + competition name + season; maintain provider-specific IDs in a mapping table.
2. Resolve teams by competition context, normalized name, country and provider ID mappings.
3. Resolve fixtures by competition/season, home team, away team, kickoff timestamp and status. Never match on team names alone.
4. Resolve players by provider ID mapping plus team/season context; names alone are insufficient.
5. If a match cannot be resolved confidently, quarantine it. Do not create a second fixture automatically.

## Field-level ownership
- Fixtures, kickoff and match status: BSD primary only.
- Bookmaker markets and odds: Nesine primary; iddaa.com remains the only configured secondary fallback. Bilyoner, Oley and Misli are disabled. BSD odds observations, when present, remain a separate non-bookmaker feed and cannot replace the Nesine/fallback bookmaker record in coupon selection.
- No provider may overwrite another provider's odds. Every price and selection retains its own provider and bookmaker identity.
- Match/team/player statistics: provider-specific field ownership registry. BSD team statistics are enabled only for Denmark Superliga (`den.1`) and Norway Eliteserien (`nor.1`) through the authenticated `/events/{id}/stats/` and `/events/{id}/` endpoints (team stats and half-time scores); all other leagues remain disabled until their own coverage benchmark passes.
- xG/xA and other model-derived metrics: keep provider/model namespaces separate. Never average unlike models or overwrite one provider's metric with another.
- Historical event data: research/backtest namespace unless commercial reuse rights are confirmed.

## Ingestion rules
- Store each observation with: canonical entity ID, provider, provider entity ID, field, value, unit, period, home/away or player context, observed_at, source_updated_at, and payload/version.
- Use idempotency keys so repeated polling updates the same observation rather than appending duplicates.
- Normalize units and period labels, but retain the original provider value and payload.
- Distinguish missing, not covered, not yet published, null, zero and failed request. Missing is never zero.
- Apply provider-specific polling intervals and request budgets. Cache stable data and use incremental/live polling only where needed.
- Retry transient failures with bounded backoff; respect rate limits and provider terms.
- Keep secrets in environment/secret storage, never in source code or logs.

## Conflict resolution
1. Prefer the configured primary provider for that exact field and competition.
2. Use a fallback only when the primary field is absent or stale, and only if the fallback is approved for that field.
3. If providers disagree beyond a field-specific tolerance, mark the value conflicted; do not silently average it.
4. Keep both observations and provenance. The UI/model receives the selected value plus confidence/status.
5. Never combine provider-specific xG, xA, pressure or rating models as if they were the same metric.

## Candidate provider status
- BSD: primary for fixtures, kickoff and match status; approved team-stat enrichment for `den.1`, `nor.1`, `swe.2`, `ned.2` and `por.2` only. Preserve the league-scoped allowlist.
- Nesine: primary bookmaker-market collector and preferred odds source.
- iddaa.com: separately identified bookmaker-market fallback.
- Bilyoner, Oley and Misli: disabled by product decision; do not collect new records from these providers.
- Oley and Misli: planned fallbacks; disabled until a stable, permitted collector and coverage tests are completed. A record from one source must never suppress collection from another source for the same fixture.
- The Odds API: optional secondary bookmaker aggregator for Denmark Superliga (`soccer_denmark_superliga`) and Norway Eliteserien (`soccer_norway_eliteserien`), `h2h`, `spreads` and `totals` markets only. Requires `THE_ODDS_API_KEY`; collector is rate-limited to one refresh per league every 8 hours. Keep all returned bookmaker records under `sourceProvider: TheOddsAPI`.
- Open Matchday CSV history: score/result history for supported leagues. Its Denmark/Norway rows often lack detailed stats; BSD fills only fields it actually returns, preserving existing values and nulls.
- API-Football: candidate for structured match/team/player statistics; benchmark coverage and quota.
- Highlightly: candidate for fixtures/events/lineups/player and match stats; benchmark independently; no odds dependency.
- Sportmonks: candidate for detailed stats/player/referee data; trial requires billing/cancellation review before activation.
- FootyStats: candidate for team/league trends and goal/BTTS analytics; paid API, do not duplicate odds.
- football-data.org: candidate for limited competition fixture/result cross-checks; not a full event-stat provider on free tier.
- Understat: xG research comparison only unless an approved, documented access method and reuse rights are established; no unofficial scraper in production.
- xGstats: manual/visual cross-check only. Its terms prohibit bulk scraping/downloading and republishing as a dataset/feed.
- StatsBomb Open Data: separate historical research/backtesting dataset; verify applicable terms before any product/production use.
- SofaScore, Livesport, FotMob: treat as optional validation sources only until stable, permitted access and terms are verified. Do not build production dependencies on undocumented endpoints or bypass access controls.

## Benchmark and promotion gate
Test all providers against the same small set of completed and live fixtures, covering multiple leagues:
- Fixture/team/player identity match rate.
- Field coverage and null/missing rate.
- Freshness and update delay.
- Agreement against other providers and known match records.
- Historical depth and league coverage.
- Request limits, uptime, cost and legal/contractual reuse rights.

A provider is promoted only for the fields/competitions it passes. BSD team-stat enrichment is currently limited to `den.1` and `nor.1`; no global stats ownership is granted. A failed provider remains disabled and cannot affect the main pool. Keep a provider health dashboard and a rollback switch.

## Release safety
- No API key or paid subscription is assumed to exist.
- Do not enable a paid trial that may auto-renew without explicit account-owner approval.
- No provider is promoted to production solely because a sample request succeeds.
- Keep the existing BSD fixture/odds path unchanged during enrichment tests.
