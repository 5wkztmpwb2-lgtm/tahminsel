import type { CanonicalMarket } from "./types.ts";

export type BsdOddsKeyResolution =
  | { status: "matched"; rawKey: string; marketId: string; selectionId: string; line?: number }
  | { status: "unknown"; rawKey: string; reason: string };

export type BsdCoverageMarketResolution =
  | { status: "recognized"; rawKey: string; marketId: string; line?: number; requiresSelectionPayload: true }
  | { status: "quarantined"; rawKey: string; reason: string }
  | { status: "unknown"; rawKey: string; reason: string };

const ODDS_KEY_MAP: Readonly<Record<string, Omit<Extract<BsdOddsKeyResolution, { status: "matched" }>, "status" | "rawKey">>> = {
  home_win: { marketId: "match-result", selectionId: "1" },
  draw: { marketId: "match-result", selectionId: "X" },
  away_win: { marketId: "match-result", selectionId: "2" },
  btts_yes: { marketId: "both-teams-to-score", selectionId: "yes" },
  btts_no: { marketId: "both-teams-to-score", selectionId: "no" },
  over_15_goals: { marketId: "total-goals-over-under", selectionId: "over", line: 1.5 },
  under_15_goals: { marketId: "total-goals-over-under", selectionId: "under", line: 1.5 },
  over_25_goals: { marketId: "total-goals-over-under", selectionId: "over", line: 2.5 },
  under_25_goals: { marketId: "total-goals-over-under", selectionId: "under", line: 2.5 },
  over_35_goals: { marketId: "total-goals-over-under", selectionId: "over", line: 3.5 },
  under_35_goals: { marketId: "total-goals-over-under", selectionId: "under", line: 3.5 }
};

const COVERAGE_KEY_MAP: Readonly<Record<string, { marketId: string; line?: number }>> = {
  "1x2": { marketId: "match-result" },
  double_chance: { marketId: "double-chance" },
  btts: { marketId: "both-teams-to-score" },
  draw_no_bet: { marketId: "draw-no-bet" },
  over_under_05: { marketId: "total-goals-over-under", line: 0.5 },
  over_under_15: { marketId: "total-goals-over-under", line: 1.5 },
  over_under_25: { marketId: "total-goals-over-under", line: 2.5 },
  over_under_35: { marketId: "total-goals-over-under", line: 3.5 },
  total_corners: { marketId: "total-corners-over-under" },
  corners_1x2: { marketId: "most-corners-team" },
  red_card: { marketId: "red-card-occurs" },
};

const QUARANTINED_COVERAGE_KEYS: Readonly<Record<string, string>> = {
  asian_handicap: "Asian handicap source options and settlement contract are not verified; do not route to prediction.",
  total_red_cards: "The archive key does not identify a verified canonical total-red-cards market or its line/selection settlement."
};

/** Exact BSD aggregate-odds key resolver. It is deliberately separate from bookmaker-native mappings. */
export function resolveBsdOddsKey(rawKey: string): BsdOddsKeyResolution {
  if (typeof rawKey !== "string" || rawKey.trim().length === 0) {
    return { status: "unknown", rawKey: String(rawKey ?? ""), reason: "BSD odds key is empty or malformed" };
  }
  const key = rawKey.trim();
  const mapped = ODDS_KEY_MAP[key];
  return mapped
    ? { status: "matched", rawKey: key, ...mapped }
    : { status: "unknown", rawKey: key, reason: "No exact BSD aggregate-odds key mapping exists" };
}

/**
 * Resolves only the canonical market family represented by BSD's availability key.
 * Availability is not a selection quote, so this result can never authorize a prediction.
 */
export function resolveBsdCoverageMarketKey(rawKey: string): BsdCoverageMarketResolution {
  if (typeof rawKey !== "string" || rawKey.trim().length === 0) {
    return { status: "unknown", rawKey: String(rawKey ?? ""), reason: "BSD coverage key is empty or malformed" };
  }
  const key = rawKey.trim();
  if (QUARANTINED_COVERAGE_KEYS[key]) {
    return { status: "quarantined", rawKey: key, reason: QUARANTINED_COVERAGE_KEYS[key] };
  }
  const mapped = COVERAGE_KEY_MAP[key];
  return mapped
    ? { status: "recognized", rawKey: key, ...mapped, requiresSelectionPayload: true }
    : { status: "unknown", rawKey: key, reason: "No exact BSD coverage market mapping exists" };
}

/** Returns false unless the canonical market is present and permits the exact European half line. */
export function isBsdOddsKeyCatalogCompatible(
  resolution: BsdOddsKeyResolution,
  catalog: readonly CanonicalMarket[],
): boolean {
  if (resolution.status !== "matched") return false;
  const market = catalog.find((item) => item.id === resolution.marketId);
  if (!market || market.verification !== "verified") return false;
  const selections = market.selectionModel !== undefined ? market.selectionTemplates : market.selections;
  if (!Array.isArray(selections) || selections.length === 0 || selections.some(selection => selection.verification !== "verified" || selection.evidence.length === 0)) return false;
  if (!selections.some(selection => selection.id === resolution.selectionId)) return false;
  if (market.linePolicy === "european_half") {
    return resolution.line !== undefined && Number.isInteger(resolution.line * 2) && !Number.isInteger(resolution.line) && resolution.line > 0;
  }
  return resolution.line === undefined;
}
