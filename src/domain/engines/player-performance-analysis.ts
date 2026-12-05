import type {
  ExpertDataObservation,
  ObservationPeriod,
  SharedExpertBotInput,
} from "./bot-contracts.js";

const PLAYER_METRICS = new Set([
  "goals", "assists", "shots", "shots_on_target", "passes",
  "tackles", "cards", "offsides", "saves",
]);
const PLAYER_PERIODS = new Set<ObservationPeriod>([
  "first_half", "second_half", "full_time", "match",
]);

export interface PlayerMetricSummary {
  metric: string;
  metricDefinitionId: string;
  period: ObservationPeriod;
  unit: string;
  observationCount: number;
  matchCount: number;
  average: number;
  maximum: number;
  latestValue: number;
  latestObservedAt: string;
  sourceIds: readonly string[];
  evidenceIds: readonly string[];
}

export interface PlayerPerformanceAnalysis {
  contractVersion: "1";
  matchId: string;
  generatedAt: string;
  status: "available" | "insufficient_data";
  players: readonly {
    playerSubjectId: string;
    metrics: readonly PlayerMetricSummary[];
  }[];
  excludedObservationCount: number;
  warnings: readonly string[];
}

/**
 * Analysis-only player form summary. It never consumes player betting
 * selections and never emits a probability, forecast, or recommendation.
 * Only complete official historical observations from healthy sources pass.
 */
export function runPlayerPerformanceAnalysis(
  input: SharedExpertBotInput,
  generatedAt: string,
): PlayerPerformanceAnalysis {
  const generatedAtMs = Date.parse(generatedAt);
  const kickoffMs = Date.parse(input.match.kickoffAt);
  const sourceCounts = new Map<string, number>();
  for (const source of input.sources) {
    sourceCounts.set(source.sourceId, (sourceCounts.get(source.sourceId) ?? 0) + 1);
  }
  const healthySources = new Set(input.sources
    .filter((source) =>
      source.status === "available" &&
      sourceCounts.get(source.sourceId) === 1 &&
      Number.isFinite(Date.parse(source.checkedAt)) &&
      Date.parse(source.checkedAt) <= generatedAtMs,
    )
    .map((source) => source.sourceId));

  const eligible = input.observations.filter((item) =>
    item.subjectId.trim().length > 0 &&
    item.subjectId !== input.match.homeTeamId &&
    item.subjectId !== input.match.awayTeamId &&
    item.matchId.trim().length > 0 &&
    item.matchId !== input.match.matchId &&
    PLAYER_METRICS.has(item.metric) &&
    PLAYER_PERIODS.has(item.period) &&
    item.authority === "official" &&
    item.completeness === "complete" &&
    Number.isFinite(item.value) && item.value >= 0 &&
    Number.isFinite(generatedAtMs) &&
    Number.isFinite(kickoffMs) &&
    Number.isFinite(Date.parse(item.observedAt)) &&
    Date.parse(item.observedAt) < kickoffMs &&
    Date.parse(item.observedAt) <= generatedAtMs &&
    item.metricDefinitionId.trim().length > 0 &&
    item.unit.trim().length > 0 &&
    item.sourceId.trim().length > 0 &&
    healthySources.has(item.sourceId) &&
    item.evidenceId.trim().length > 0 &&
    item.observationId.trim().length > 0,
  );

  const evidenceCounts = new Map<string, number>();
  const observationCounts = new Map<string, number>();
  for (const item of eligible) {
    evidenceCounts.set(item.evidenceId, (evidenceCounts.get(item.evidenceId) ?? 0) + 1);
    observationCounts.set(item.observationId, (observationCounts.get(item.observationId) ?? 0) + 1);
  }
  const accepted = eligible.filter((item) =>
    evidenceCounts.get(item.evidenceId) === 1 &&
    observationCounts.get(item.observationId) === 1,
  );

  const groups = new Map<string, ExpertDataObservation[]>();
  for (const item of accepted) {
    const key = [
      item.subjectId, item.metric, item.metricDefinitionId, item.period, item.unit,
    ].join("::");
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }

  const players = new Map<string, PlayerMetricSummary[]>();
  for (const group of groups.values()) {
    const ordered = [...group].sort((a, b) =>
      Date.parse(b.observedAt) - Date.parse(a.observedAt),
    );
    const latest = ordered[0]!;
    const sum = ordered.reduce((total, item) => total + item.value, 0);
    const summary: PlayerMetricSummary = {
      metric: latest.metric,
      metricDefinitionId: latest.metricDefinitionId,
      period: latest.period,
      unit: latest.unit,
      observationCount: ordered.length,
      matchCount: new Set(ordered.map((item) => item.matchId)).size,
      average: Math.round((sum / ordered.length) * 100) / 100,
      maximum: Math.max(...ordered.map((item) => item.value)),
      latestValue: latest.value,
      latestObservedAt: latest.observedAt,
      sourceIds: [...new Set(ordered.map((item) => item.sourceId))].sort(),
      evidenceIds: ordered.map((item) => item.evidenceId),
    };
    const summaries = players.get(latest.subjectId) ?? [];
    summaries.push(summary);
    players.set(latest.subjectId, summaries);
  }

  const playerRows = [...players.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([playerSubjectId, metrics]) => ({
      playerSubjectId,
      metrics: metrics.sort((a, b) =>
        a.metric.localeCompare(b.metric) || a.period.localeCompare(b.period),
      ),
    }));

  return {
    contractVersion: "1",
    matchId: input.match.matchId,
    generatedAt,
    status: playerRows.length > 0 ? "available" : "insufficient_data",
    players: playerRows,
    excludedObservationCount: input.observations.length - accepted.length,
    warnings: playerRows.length > 0 ? [] : ["no_verified_player_history"],
  };
}
