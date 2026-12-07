import type { ExpertDataObservation, ExpertMatchIdentity, MeaningVerifiedSelection } from "./bot-contracts.js";
import { isRuntimeIssuedMeaningSelection } from "./meaning-verified-selection.js";
import { INITIAL_MARKET_CATALOG } from "../bets/catalog.js";
import { PLAYER_MARKET_METRICS } from "./player-performance-bot.js";

const PREVIEWABLE_PLAYER_MARKETS = new Set([
  "player-to-score",
  "player-to-assist",
  "player-shots",
  "player-shots-on-target",
  "player-goalkeeper-saves",
  "player-passes",
  "player-passes-completed",
  "player-tackles",
  "player-fouls-committed",
  "player-fouls-won",
  "player-offside",
]);

export interface BsdArchivePlayerPreview {
  marketId: string;
  selectionId: string;
  metric: string;
  threshold: number;
  status: "interpreted" | "insufficient_data";
  probability?: number;
  confidence?: "low";
  sampleSize: number;
  sourceId: "bsd-archive";
  authority: "secondary";
  calibrationStatus: "experimental";
  evidenceIds: readonly string[];
}

/**
 * Diagnostic-only player baseline from historical BSD playerStats.
 * It uses only selected-player, complete secondary archive appearances and
 * never creates production ExpertBotOutput or validated forecasts.
 */
export function previewBsdArchivePlayerPerformance(
  match: Pick<ExpertMatchIdentity, "matchId" | "kickoffAt">,
  selections: readonly MeaningVerifiedSelection[],
  observations: readonly ExpertDataObservation[],
): BsdArchivePlayerPreview[] {
  const archiveRows = observations.filter(row =>
    row.sourceId === "bsd-archive" && row.authority === "secondary" &&
    row.completeness === "complete" && row.period === "full_time",
  );
  const output: BsdArchivePlayerPreview[] = [];
  for (const selection of selections) {
    if (!isRuntimeIssuedMeaningSelection(selection) ||
        !PREVIEWABLE_PLAYER_MARKETS.has(selection.marketId)) continue;
    const metric = PLAYER_MARKET_METRICS[selection.marketId];
    const market = INITIAL_MARKET_CATALOG.find(item => item.id === selection.marketId);
    if (!metric || !market) continue;
    const threshold = market.selectionModel === "player_threshold"
      ? selection.threshold
      : 1;
    if (threshold === undefined || !Number.isSafeInteger(threshold) || threshold < 0) {
      output.push({
        marketId: selection.marketId, selectionId: selection.selectionId, metric,
        threshold: 0, status: "insufficient_data", sampleSize: 0,
        sourceId: "bsd-archive", authority: "secondary",
        calibrationStatus: "experimental", evidenceIds: [],
      });
      continue;
    }
    const kickoffMs = Date.parse(match.kickoffAt);
    const rows = archiveRows.filter(row => {
      const observedAt = Date.parse(row.observedAt);
      return row.subjectId === selection.selectionId && row.metric === metric &&
        row.matchId !== match.matchId && row.matchId.trim().length > 0 &&
        row.observationId.trim().length > 0 && row.evidenceId.trim().length > 0 &&
        Number.isSafeInteger(row.value) && row.value >= 0 &&
        Number.isFinite(kickoffMs) && Number.isFinite(observedAt) && observedAt < kickoffMs;
    });
    const byMatch = new Map<string, ExpertDataObservation[]>();
    for (const row of rows) {
      const group = byMatch.get(row.matchId) ?? [];
      group.push(row);
      byMatch.set(row.matchId, group);
    }
    const history = [...byMatch.values()]
      .filter(group => group.length === 1)
      .map(group => group[0]!)
      .sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt))
      .slice(0, 10);
    if (history.length < 5) {
      output.push({
        marketId: selection.marketId, selectionId: selection.selectionId, metric,
        threshold, status: "insufficient_data", sampleSize: history.length,
        sourceId: "bsd-archive", authority: "secondary",
        calibrationStatus: "experimental", evidenceIds: history.map(row => row.evidenceId),
      });
      continue;
    }
    const hits = history.filter(row => row.value >= threshold).length;
    // Laplace smoothing avoids reporting absolute certainty from a tiny sample.
    const probability = (hits + 1) / (history.length + 2);
    output.push({
      marketId: selection.marketId, selectionId: selection.selectionId, metric,
      threshold, status: "interpreted", probability, confidence: "low",
      sampleSize: history.length, sourceId: "bsd-archive", authority: "secondary",
      calibrationStatus: "experimental", evidenceIds: history.map(row => row.evidenceId),
    });
  }
  return output;
}
