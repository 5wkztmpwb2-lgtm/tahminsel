import { writeFileSync } from "node:fs";
import { INITIAL_MARKET_CATALOG } from "../src/domain/bets/catalog.js";
import { PRODUCTION_SOURCE_MARKET_MAPPINGS } from "../src/domain/bets/production-mappings.js";
import { buildMarketMappingReadiness } from "../src/domain/bets/mapping-readiness.js";
import { getMarketUiCategory, MARKET_UI_CATEGORY_LABELS } from "../src/domain/bets/market-ui-category.js";

const isPlayerMarket = (market: (typeof INITIAL_MARKET_CATALOG)[number]): boolean =>
  market.id.startsWith("player-") ||
  market.family === "player_stats" ||
  market.selectionModel === "player_selection" ||
  market.selectionModel === "player_threshold";

const playerMarkets = INITIAL_MARKET_CATALOG.filter(isPlayerMarket);
// These canonical rows have no equivalent in the captured official Nesine
// football OutcomeGroups dictionary (CCAll.min.js build 10982625400).
// Similar-looking provider markets are already represented separately where
// settlement differs (e.g. card points vs card count, team thresholds vs totals).
const NESINE_REPLACED_MARKET_IDS = new Set(["total-corner-handicap", "first-half-corner-handicap"]);
const NESINE_NOT_OFFERED_MARKET_IDS = new Set([
  "second-half-corners-over-under",
  "extra-time-corners-over-under",
  "second-half-most-corners-team",
  "extra-time-most-corners-team",
  "second-half-corner-handicap",
  "extra-time-corner-handicap",
  "total-cards-over-under",
  "first-half-total-cards-over-under",
  "home-team-fouls",
  "away-team-fouls",
  "first-half-offsides-over-under",
  "total-offsides-over-under",
  "first-half-shots-over-under",
  "total-shots-over-under",
  "total-shots-on-target-over-under",
  "first-half-shots-on-target-over-under",
  "first-half-throw-ins",
  "second-half-throw-ins",
  "first-half-fouls-committed",
  "second-half-fouls-committed",
  "total-fouls",
  "fouls-won",
  "first-half-fouls-won",
  "second-half-fouls-won",
  "team-passes-completed",
  "first-half-passes-attempted",
  "second-half-passes-attempted",
  "total-passes",
  "first-half-passes-completed",
  "second-half-passes-completed",
  "total-passes-completed",
  "first-half-passes-failed",
  "second-half-passes-failed",
  "total-passes-failed",
  "first-half-team-possession",
  "second-half-team-possession",
  "var-check",
  "var-review",
  "var-decision-changed",
  "home-first_half-goal-band",
  "home-second_half-goal-band",
  "home-full_time-goal-band",
  "away-first_half-goal-band",
  "away-second_half-goal-band",
  "away-full_time-goal-band",
  "home-first_half-to-score",
  "home-first_half-clean-sheet",
  "home-second_half-to-score",
  "home-second_half-clean-sheet",
  "home-full_time-to-score",
  "away-first_half-to-score",
  "away-first_half-clean-sheet",
  "away-second_half-to-score",
  "away-second_half-clean-sheet",
  "away-full_time-to-score",
  "home-team-concede-half-pattern",
  "away-team-concede-half-pattern",
  "home-half-goals-and-full-time-result",
  "home-half-conceded-and-full-time-result",
  "away-half-goals-and-full-time-result",
  "away-half-conceded-and-full-time-result",
  "home-team-goals-and-match-result",
  "home-team-win-to-nil",
  "away-team-goals-and-match-result",
  "away-team-win-to-nil",
  "home-team-cards-over-under",
  "away-team-cards-over-under",
  "corner-time",
  "card-time",
  "kickoff-team",
  "added-time-minutes",
  "woodwork-count",
  "first-half-penalties-over-under",
  "second-half-penalties-over-under",
  "total-penalties-over-under",
  "second-half-total-cards-over-under",
  "first-half-most-cards-team",
  "second-half-most-cards-team",
  "most-cards-team",
  "home-team-goals-odd-even",
  "away-team-goals-odd-even",
  "second-half-corners-odd-even",
  "total-corner-handicap",
  "first-half-corner-handicap",
  "home-team-corners-odd-even",
  "away-team-corners-odd-even",
  "first-half-added-time-goal",
  "second-half-added-time-goal",
  "direct-red-card",
  "team-running-distance",
  "total-running-distance",
]);
const notOfferedMarkets = INITIAL_MARKET_CATALOG.filter(
  (market) => !isPlayerMarket(market) && NESINE_NOT_OFFERED_MARKET_IDS.has(market.id),
);
const appMarkets = INITIAL_MARKET_CATALOG.filter(
  (market) => !isPlayerMarket(market) && !NESINE_NOT_OFFERED_MARKET_IDS.has(market.id),
);
const appMarketIds = new Set(appMarkets.map((market) => market.id));
const rows = buildMarketMappingReadiness(
  INITIAL_MARKET_CATALOG,
  PRODUCTION_SOURCE_MARKET_MAPPINGS,
  ["nesine"],
);
const readinessByMarket = new Map(rows.map((row) => [row.marketId, row]));
const blockedMarkets = new Map<string, { reason: string; selectionCount: number }>();
// Card-points markets have their own canonical settlement policy and
// Nesine-specific evidence. They must remain distinct from card-count markets,
// not be quarantined for lacking equivalence to card-count settlement.
const mappedMarketIds = new Set(
  PRODUCTION_SOURCE_MARKET_MAPPINGS
    .filter((mapping) => mapping.bookmaker === "nesine" && appMarketIds.has(mapping.marketId))
    .map((mapping) => mapping.marketId),
);
// Include every Nesine-verified catalog market, even when no production label
// mapping exists yet. This makes verified-but-unmatched markets visible as
// "missing" instead of silently counting them among markets not offered.
// Unverified catalog rows remain out of selectable market rows; only the explicit
// quarantine list below is surfaced as a blocked, non-selectable status row.
const catalogVerifiedMarketIds = new Set(
  rows.filter((row) => row.catalogVerified && appMarketIds.has(row.marketId)).map((row) => row.marketId),
);
const supportedMarketIds = new Set([
  ...mappedMarketIds,
  ...catalogVerifiedMarketIds,
  ...blockedMarkets.keys(),
]);
const supportedMarkets = appMarkets.filter((market) => supportedMarketIds.has(market.id));
const verifiedMappedMarketCount = rows.filter((row) =>
  appMarketIds.has(row.marketId) && row.catalogVerified && row.mappedSelectionIds.length > 0,
).length;
const verifiedUnmappedMarketCount = rows.filter((row) =>
  appMarketIds.has(row.marketId) && row.catalogVerified && row.mappedSelectionIds.length === 0,
).length;
const quarantinedMarketCount = appMarkets.length -
  verifiedMappedMarketCount - verifiedUnmappedMarketCount;
const summary = {
  bookmaker: "nesine",
  totalMarkets: supportedMarkets.length,
  verifiedMappedMarketCount,
  verifiedUnmappedMarketCount,
  quarantinedMarketCount,
  ready: 0,
  partial: 0,
  missing: 0,
  unverified: 0,
  conflicted: 0,
  catalogUnverified: 0,
  blocked: 0,
  productionReady: false,
};
const markets = supportedMarkets.map((market) => {
  const category = getMarketUiCategory(market);
  const blocked = blockedMarkets.get(market.id);
  const readiness = readinessByMarket.get(market.id);
  const status = blocked ? "blocked" : readiness?.status ?? "missing";
  if (status === "blocked") summary.blocked += 1;
  else if (status === "ready") summary.ready += 1;
  else if (status === "partial") summary.partial += 1;
  else if (status === "missing") summary.missing += 1;
  else if (status === "unverified") summary.unverified += 1;
  else if (status === "conflicted") summary.conflicted += 1;
  else if (status === "catalog_unverified") summary.catalogUnverified += 1;
  return {
    id: market.id,
    label: market.labelTr,
    family: market.family,
    category,
    categoryLabel: MARKET_UI_CATEGORY_LABELS[category],
    status,
    reason: blocked?.reason,
    catalogVerified: readiness?.catalogVerified ?? false,
    requiredSelectionCount: blocked?.selectionCount ?? readiness?.requiredSelectionIds.length ?? 0,
    mappedSelectionCount: readiness?.mappedSelectionIds.length ?? 0,
    missingSelectionCount: blocked?.selectionCount ?? readiness?.missingSelectionIds.length ?? 0,
  };
});
const hiddenMarkets = appMarkets
  .filter((market) => !supportedMarketIds.has(market.id))
  .map((market) => ({
    id: market.id,
    label: market.labelTr,
    family: market.family,
    catalogVerification: market.verification,
    hasNesineMarketEvidence: market.evidence?.some((item) => item.bookmaker === "nesine") ?? false,
    readiness: readinessByMarket.get(market.id)?.status ?? "not_offered_or_not_mapped",
  }));
summary.productionReady =
  hiddenMarkets.length === 0 &&
  summary.ready === summary.totalMarkets &&
  summary.blocked === 0 &&
  summary.partial === 0 &&
  summary.missing === 0 &&
  summary.unverified === 0 &&
  summary.conflicted === 0 &&
  summary.catalogUnverified === 0;

const report = {
  status: "success",
  source: "Nesine-supported canonical markets + explicitly blocked ambiguous outcome and settlement markets",
  updatedAt: new Date().toISOString(),
  summary: [summary],
  totalCatalogMarkets: INITIAL_MARKET_CATALOG.length,
  appScopeMarketCount: appMarkets.length,
  excludedPlayerMarketCount: playerMarkets.length,
  excludedNotOfferedMarketCount: notOfferedMarkets.length,
  excludedNotOfferedMarkets: notOfferedMarkets.map((market) => ({
    id: market.id,
    label: market.labelTr,
    reason: NESINE_REPLACED_MARKET_IDS.has(market.id)
      ? "legacy three-way corner-handicap catalog row does not match Nesine two-way outcomes; replaced by a Nesine-specific canonical market"
      : "not present in the captured official Nesine football market dictionary",
  })),
  hiddenUnverifiedOrNotOfferedMarketCount: hiddenMarkets.length,
  hiddenMarkets,
  markets,
};
writeFileSync("market-readiness.json", JSON.stringify(report, null, 2) + "\n");
console.log(JSON.stringify(report.summary, null, 2));
console.log("NESINE_MARKETS_BLOCKED=" + JSON.stringify(markets.filter((market) => market.status === "blocked").map(({ id, label, categoryLabel, reason }) => ({ id, label, categoryLabel, reason }))));
console.log("NESINE_MARKETS_MISSING=" + JSON.stringify(markets.filter((market) => market.status === "missing").map(({ id, label, categoryLabel, requiredSelectionCount }) => ({ id, label, categoryLabel, requiredSelectionCount }))));
console.log("NESINE_MARKETS_UNVERIFIED=" + JSON.stringify(markets.filter((market) => ["unverified", "catalog_unverified", "conflicted", "partial"].includes(market.status)).map(({ id, label, categoryLabel, status }) => ({ id, label, categoryLabel, status }))));
console.log("NESINE_APP_SCOPE_MARKETS=" + report.appScopeMarketCount);
console.log("NESINE_EXCLUDED_PLAYER_MARKETS=" + report.excludedPlayerMarketCount);
console.log("NESINE_EXCLUDED_NOT_OFFERED_MARKETS=" + report.excludedNotOfferedMarketCount);
console.log("NESINE_NOT_OFFERED_MARKET_IDS=" + JSON.stringify(notOfferedMarkets.map((market) => market.id)));
console.log("NESINE_MARKETS_HIDDEN_UNVERIFIED_OR_NOT_OFFERED=" + report.hiddenUnverifiedOrNotOfferedMarketCount);
console.log("NESINE_HIDDEN_MARKETS=" + JSON.stringify(hiddenMarkets));
