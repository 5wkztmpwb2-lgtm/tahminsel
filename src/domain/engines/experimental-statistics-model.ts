import type { ObservationBotModel } from "./observation-specialist-bots.js";

const MINIMUM_MATCHES_PER_TEAM = 10;
const MAX_MATCHES_PER_TEAM = 10;

const MARKET_FEATURES: Readonly<Record<string, { metric: string; period: "first_half" | "full_time" }>> = {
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
};

const SUPPORTED_MARKETS = Object.keys(MARKET_FEATURES);

function parseSelection(selectionId: string): { side: "over" | "under"; line: number } | null {
  const match = /^(over|under):(\\d+\\.5)$/.exec(selectionId);
  if (!match) return null;
  const line = Number(match[2]);
  return Number.isFinite(line) && line >= 0.5 && line <= 99.5
    ? { side: match[1] as "over" | "under", line }
    : null;
}

/**
 * Experimental team-specific empirical baseline for match-stat markets.
 * It combines each upcoming side's own recent observations; it does not
 * pretend that unrelated opponents form a paired historical match sample.
 * The model remains experimental and cannot price production selections.
 */
export function createExperimentalStatisticsModel(): ObservationBotModel {
  return {
    modelId: "team-specific-stat-frequency",
    modelVersion: "1.1.0",
    calibrationStatus: "experimental",
    supportedMarketIds: SUPPORTED_MARKETS,
    predict({ match, selection, observations }) {
      const parsed = parseSelection(selection.selectionId);
      const feature = MARKET_FEATURES[selection.marketId];
      const kickoffMs = Date.parse(match.kickoffAt);
      if (!parsed || !feature || !Number.isFinite(kickoffMs) ||
          !match.homeTeamId || !match.awayTeamId || match.homeTeamId === match.awayTeamId) return null;

      const teamSamples = (teamId: string) => {
        const byMatch = new Map<string, (typeof observations)[number]>();
        for (const row of observations) {
          if (row.subjectId !== teamId || row.metric !== feature.metric || row.period !== feature.period) continue;
          const observedAt = Date.parse(row.observedAt);
          if (row.matchId === match.matchId || !row.matchId.trim() ||
              (row.teamSide !== "home" && row.teamSide !== "away") ||
              !Number.isFinite(observedAt) || observedAt >= kickoffMs ||
              !Number.isFinite(row.value) || row.value < 0 ||
              !row.metricDefinitionId.trim() || !row.unit.trim() ||
              !row.evidenceId.trim() || !row.observationId.trim()) return null;
          if (byMatch.has(row.matchId)) return null;
          byMatch.set(row.matchId, row);
        }
        return [...byMatch.values()]
          .sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt))
          .slice(0, MAX_MATCHES_PER_TEAM);
      };

      const homeSamples = teamSamples(match.homeTeamId);
      const awaySamples = teamSamples(match.awayTeamId);
      if (!homeSamples || !awaySamples ||
          homeSamples.length < MINIMUM_MATCHES_PER_TEAM ||
          awaySamples.length < MINIMUM_MATCHES_PER_TEAM) return null;

      const definitions = new Set([...homeSamples, ...awaySamples].map(row => row.metricDefinitionId));
      const units = new Set([...homeSamples, ...awaySamples].map(row => row.unit));
      if (definitions.size !== 1 || units.size !== 1) return null;

      let sampleCount = 0;
      let hits = 0;
      for (const home of homeSamples) {
        for (const away of awaySamples) {
          const total = home.value + away.value;
          sampleCount += 1;
          if (parsed.side === "over" ? total > parsed.line : total < parsed.line) hits += 1;
        }
      }
      if (sampleCount < MINIMUM_MATCHES_PER_TEAM * MINIMUM_MATCHES_PER_TEAM) return null;

      return {
        probability: hits / sampleCount,
        confidence: "low",
        rationaleCodes: [
          "experimental_team_specific_history",
          "independent_team_sample_combinations",
          `sample_size_${sampleCount}`,
        ],
        evidenceIds: [...new Set([...homeSamples, ...awaySamples].map(row => row.evidenceId))],
      };
    },
  };
}
