import type {
  ObservationBotModel,
  ObservationBotPrediction,
} from "./observation-specialist-bots.js";
import type { ExpertDataObservation } from "./bot-contracts.js";

const MINIMUM_MATCHES = 20;
const MAXIMUM_LINE = 99.5;

const MARKET_FEATURES: Readonly<Record<string, { metric: string; period: "first_half" | "second_half" | "full_time" }>> = {
  "total-corners-over-under": { metric: "corners", period: "full_time" },
  "first-half-corners-over-under": { metric: "corners", period: "first_half" },
};

const SUPPORTED_MARKETS = [
  "total-corners-over-under",
  "first-half-corners-over-under",
] as const;

function parseSelection(selectionId: string): { side: "over" | "under"; line: number } | null {
  const match = /^(over|under):(\d+\.5)$/.exec(selectionId);
  if (!match) return null;
  const line = Number(match[2]);
  return Number.isFinite(line) && line >= 0.5 && line <= MAXIMUM_LINE
    ? { side: match[1] as "over" | "under", line }
    : null;
}

interface PairedSample {
  total: number;
  evidenceIds: readonly string[];
}

/**
 * Experimental paired-frequency baseline for corner totals.
 *
 * Only exact home/away pairs from the same historical event, source,
 * observation time, unit and metric definition are admitted. This model
 * remains experimental and cannot produce production-priced forecasts.
 */
export function createExperimentalStatisticsModel(): ObservationBotModel {
  return {
    modelId: "historical-stat-frequency",
    modelVersion: "1.1.0",
    calibrationStatus: "experimental",
    supportedMarketIds: [...SUPPORTED_MARKETS],
    predict({ match, selection, observations }): ObservationBotPrediction | null {
      const parsed = parseSelection(selection.selectionId);
      const feature = MARKET_FEATURES[selection.marketId];
      if (!parsed || !feature || selection.period !== feature.period ||
          selection.line !== undefined && selection.line !== parsed.line ||
          selection.threshold !== undefined || selection.teamName !== undefined ||
          selection.participantName !== undefined) return null;

      const kickoffAt = Date.parse(match.kickoffAt);
      if (!Number.isFinite(kickoffAt)) return null;

      const relevant = observations.filter((row) =>
        row.metric === feature.metric && row.period === feature.period &&
        row.matchId !== match.matchId && row.matchId.trim().length > 0 &&
        row.authority === "official" && row.completeness === "complete" &&
        row.unit === "count" && Number.isSafeInteger(row.value) && row.value >= 0 &&
        row.metricDefinitionId.trim().length > 0 &&
        row.sourceId.trim().length > 0 &&
        row.evidenceId.trim().length > 0 &&
        row.observationId.trim().length > 0 &&
        Number.isFinite(Date.parse(row.observedAt)) &&
        Date.parse(row.observedAt) < kickoffAt
      );

      // Reject duplicate evidence/observation identifiers before pairing.
      const evidenceCounts = new Map<string, number>();
      const observationCounts = new Map<string, number>();
      for (const row of relevant) {
        evidenceCounts.set(row.evidenceId, (evidenceCounts.get(row.evidenceId) ?? 0) + 1);
        observationCounts.set(row.observationId, (observationCounts.get(row.observationId) ?? 0) + 1);
      }
      const unambiguous = relevant.filter((row) =>
        evidenceCounts.get(row.evidenceId) === 1 &&
        observationCounts.get(row.observationId) === 1
      );

      const byMatch = new Map<string, ExpertDataObservation[]>();
      for (const row of unambiguous) {
        const rows = byMatch.get(row.matchId) ?? [];
        rows.push(row);
        byMatch.set(row.matchId, rows);
      }

      const samples: PairedSample[] = [];
      for (const [matchId, rows] of byMatch) {
        if (!matchId.trim() || rows.length !== 2) continue;
        const home = rows.filter((row) => row.teamSide === "home");
        const away = rows.filter((row) => row.teamSide === "away");
        if (home.length !== 1 || away.length !== 1) continue;
        const h = home[0]!;
        const a = away[0]!;
        if (h.metricDefinitionId !== a.metricDefinitionId ||
            h.unit !== a.unit || h.sourceId !== a.sourceId ||
            h.observedAt !== a.observedAt) continue;
        samples.push({ total: h.value + a.value, evidenceIds: [h.evidenceId, a.evidenceId] });
      }

      if (samples.length < MINIMUM_MATCHES) return null;

      const hits = samples.filter((sample) => parsed.side === "over"
        ? sample.total > parsed.line
        : sample.total < parsed.line).length;

      // Laplace smoothing avoids unjustified 0% / 100% forecasts in small samples.
      const probability = (hits + 1) / (samples.length + 2);
      if (!Number.isFinite(probability) || probability < 0 || probability > 1) return null;

      return {
        probability,
        confidence: "low",
        rationaleCodes: [
          "experimental_historical_corner_frequency",
          "paired_home_away_match_samples",
          "same_source_definition_and_timestamp",
          "laplace_smoothed_probability",
          `sample_size_${samples.length}`,
        ],
        evidenceIds: samples.flatMap((sample) => sample.evidenceIds),
      };
    },
  };
}
