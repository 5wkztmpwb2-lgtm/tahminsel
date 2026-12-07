import type {
  ObservationBotModel,
} from "./observation-specialist-bots.js";

const MINIMUM_MATCHES = 10;

const MARKET_FEATURES: Readonly<Record<string, { metric: string; period: "first_half" | "second_half" | "full_time" }>> = {
  "total-corners-over-under": { metric: "corners", period: "full_time" },
  "first-half-corners-over-under": { metric: "corners", period: "first_half" },
  "first-half-shots-over-under": { metric: "shots", period: "first_half" },
  "total-shots-over-under": { metric: "shots", period: "full_time" },
  "total-shots-on-target-over-under": { metric: "shots_on_target", period: "full_time" },
  "first-half-shots-on-target-over-under": { metric: "shots_on_target", period: "first_half" },
  "total-offsides-over-under": { metric: "offsides", period: "full_time" },
  "first-half-offsides-over-under": { metric: "offsides", period: "first_half" },
  "total-fouls": { metric: "fouls", period: "full_time" },
  "first-half-fouls-committed": { metric: "fouls", period: "first_half" },
  "second-half-fouls-committed": { metric: "fouls", period: "second_half" },
};

const SUPPORTED_MARKETS = [
  "total-corners-over-under",
  "first-half-corners-over-under",
  "first-half-shots-over-under",
  "total-shots-over-under",
  "total-shots-on-target-over-under",
  "first-half-shots-on-target-over-under",
  "total-offsides-over-under",
  "first-half-offsides-over-under",
  "total-fouls",
  "first-half-fouls-committed",
  "second-half-fouls-committed",
] as const;

function parseSelection(selectionId: string): { side: "over" | "under"; line: number } | null {
  const match = /^(over|under):(\d+\.5)$/.exec(selectionId);
  if (!match) return null;
  const line = Number(match[2]);
  return Number.isFinite(line) && line >= 0.5 && line <= 99.5
    ? { side: match[1] as "over" | "under", line }
    : null;
}

/**
 * Experimental empirical-frequency baseline for match-stat markets.
 * A sample is admitted only when both teams have exactly one valid row for
 * the same historical match and metric definition. It is not calibrated for
 * production pricing; it exists for backtesting and pipeline validation.
 */
export function createExperimentalStatisticsModel(): ObservationBotModel {
  return {
    modelId: "historical-stat-frequency",
    modelVersion: "1.0.0",
    calibrationStatus: "experimental",
    supportedMarketIds: [...SUPPORTED_MARKETS],
    predict({ match, selection, observations }) {
      const parsed = parseSelection(selection.selectionId);
      const feature = MARKET_FEATURES[selection.marketId];
      if (!parsed || !feature) return null;

      const byMatch = new Map<string, (typeof observations)[number][]>();
      const relevantObservations = observations.filter(row =>
        row.metric === feature.metric && row.period === feature.period
      );
      for (const row of relevantObservations) {
        if (row.matchId === match.matchId || !row.matchId.trim() ||
            (row.teamSide !== "home" && row.teamSide !== "away") ||
            !Number.isFinite(row.value) || row.value < 0) return null;
        const rows = byMatch.get(row.matchId) ?? [];
        rows.push(row);
        byMatch.set(row.matchId, rows);
      }

      const samples: { total: number; evidenceIds: string[] }[] = [];
      for (const [matchId, rows] of byMatch) {
        if (!matchId.trim() || rows.length !== 2) continue;
        const home = rows.filter(row => row.teamSide === "home");
        const away = rows.filter(row => row.teamSide === "away");
        if (home.length !== 1 || away.length !== 1) continue;
        if (home[0]!.metric !== away[0]!.metric ||
            home[0]!.metricDefinitionId !== away[0]!.metricDefinitionId ||
            home[0]!.unit !== away[0]!.unit) continue;
        samples.push({
          total: home[0]!.value + away[0]!.value,
          evidenceIds: [home[0]!.evidenceId, away[0]!.evidenceId],
        });
      }

      if (samples.length < MINIMUM_MATCHES) return null;
      const hits = samples.filter(sample => parsed.side === "over"
        ? sample.total > parsed.line
        : sample.total < parsed.line).length;
      const probability = hits / samples.length;
      return {
        probability,
        confidence: "low",
        rationaleCodes: [
          "experimental_historical_frequency",
          "paired_home_away_match_samples",
          `sample_size_${samples.length}`,
        ],
        evidenceIds: samples.flatMap(sample => sample.evidenceIds),
      };
    },
  };
}
