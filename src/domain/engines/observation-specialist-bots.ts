import { isRuntimeIssuedMeaningSelection } from "./meaning-verified-selection.js";
import { MATCH_STATISTICS_BOT_ROUTABLE_IDS } from "./market-ownership.js";
import {
  meaningSelectionIdentityFields,
  validateExpertBotOutput,
  type ExpertBotOutput,
  type MeaningSelectionIdentityFields,
  type ExpertBotId,
  type ExpertDataObservation,
  type ExpertForecast,
  type SharedExpertBotInput,
} from "./bot-contracts.js";

export interface ObservationBotPrediction {
  probability: number;
  confidence: "low" | "medium" | "high";
  rationaleCodes: readonly string[];
  evidenceIds: readonly string[];
}

export interface ObservationBotModel {
  modelId: string;
  modelVersion: string;
  calibrationStatus: "validated" | "experimental" | "unavailable";
  supportedMarketIds: readonly string[];
  predict(context: {
    match: SharedExpertBotInput["match"];
    selection: SharedExpertBotInput["selections"][number];
    observations: readonly ExpertDataObservation[];
  }): ObservationBotPrediction | null;
}

export interface ObservationBotOptions {
  generatedAt: string;
  model?: ObservationBotModel;
}

export const CARD_MARKET_RULES = {
  "total-card-points-over-under": {
    metric:"nesine_card_points", metricDefinitionId:"nesine_card_points_v1",
    unit:"points", scope:"paired",
  },
  "first-half-card-points-over-under": {
    metric:"nesine_card_points", metricDefinitionId:"nesine_card_points_v1",
    unit:"points", scope:"paired",
  },
  "team-most-card-points": {
    metric:"nesine_card_points", metricDefinitionId:"nesine_card_points_v1",
    unit:"points", scope:"both_teams",
  },
  "home-team-card-points-over-under": {
    metric:"nesine_card_points", metricDefinitionId:"nesine_card_points_v1",
    unit:"points", scope:"team", teamId:"home",
  },
  "away-team-card-points-over-under": {
    metric:"nesine_card_points", metricDefinitionId:"nesine_card_points_v1",
    unit:"points", scope:"team", teamId:"away",
  },
  "red-card-occurs": {
    metric:"red_card_events", metricDefinitionId:"red_card_events_v1",
    unit:"events", scope:"paired",
  },
} as const;

const MATCH_STAT_MARKETS = MATCH_STATISTICS_BOT_ROUTABLE_IDS;

function blocked(selection: MeaningSelectionIdentityFields, reason: string): ExpertForecast {
  return { ...meaningSelectionIdentityFields(selection), status: "blocked", rationaleCodes: [],
    sourceIds: [], evidenceIds: [], blockedReason: reason };
}
function insufficient(selection: MeaningSelectionIdentityFields, reason: string): ExpertForecast {
  return { ...meaningSelectionIdentityFields(selection), status: "insufficient_data",
    rationaleCodes: [reason], sourceIds: [], evidenceIds: [] };
}

export const STAT_METRIC_BY_MARKET: Readonly<Record<string, string>> = {
  "total-corners-over-under":"corners",
  "first-half-corners-over-under":"corners",
  "team-shots":"shots",
  "team-shots-on-target":"shots_on_target",
  "total-shots-on-target-over-under":"shots_on_target",
  "first-half-shots-on-target-over-under":"shots_on_target",
  "team-fouls":"fouls",
  "team-offsides":"offsides",
  "team-throw-ins":"throw_ins",
  "total-throw-ins":"throw_ins",
  "first-half-team-fouls":"fouls",
  "first-half-team-shots-on-target":"shots_on_target",
  "first-half-team-offsides":"offsides",
  "first-half-team-shots":"shots",
  "first-half-team-throw-ins":"throw_ins",
  "team-possession":"possession",
  "team-tackles":"tackles",
  "team-interceptions":"interceptions",
  "team-successful-dribbles":"successful_dribbles",
  "team-aerial-duels-won":"aerial_duels_won",
  "total-goalkeeper-saves":"goalkeeper_saves",
  "team-goal-kicks":"goal_kicks",
  "total-goal-kicks":"goal_kicks",
  "first-half-team-goal-kicks":"goal_kicks",
  "first-half-total-goal-kicks":"goal_kicks",
  "next-corner-team":"corners",
  "nesine-two-way-corner-handicap":"corners",
  "nesine-first-half-two-way-corner-handicap":"corners",
  "red-card-occurs":"red_card_events",
  "woodwork-count-threshold":"woodwork",
  "team-woodwork-count-threshold":"woodwork",
  "total-corners-range":"corners",
  "first-half-corners-range":"corners",
  "first-corner-team":"corners",
  "home-team-corners-over-under":"corners",
  "away-team-corners-over-under":"corners",
  "both-teams-corners-threshold":"corners",
  "both-teams-corners-each-half-threshold":"corners",
  "first-half-most-corners-team":"corners",
  "most-corners-team":"corners",
  "match-combo":"match_combo",
  "bench-red-card-occurs":"bench_red_card_events",
  "bench-yellow-card-occurs":"bench_yellow_card_events",
};
const FIXED_TEAM_SIDE_BY_MARKET: Readonly<Record<string,"home"|"away">> = {
  "home-team-corners-over-under":"home",
  "away-team-corners-over-under":"away",
};
const PAIRED_TEAM_MARKET_IDS = new Set(["total-goalkeeper-saves"]);

function periodMatches(selectionPeriod: string, observationPeriod: string): boolean {
  if (selectionPeriod === "first_half") return observationPeriod === "first_half";
  if (selectionPeriod === "second_half") return observationPeriod === "second_half";
  if (selectionPeriod === "full_time") return observationPeriod === "full_time" || observationPeriod === "match";
  return observationPeriod === "full_time" || observationPeriod === "match";
}

function cardSubjectMatches(
  item: ExpertDataObservation,
  side: "home" | "away",
): boolean {
  if (item.teamSide !== side || !item.subjectId.trim()) return false;
  if (item.subjectId === "h") return side === "home";
  if (item.subjectId === "a") return side === "away";
  return true;
}

function normalizeTeamIdentity(value: string): string {
  return value.toLocaleLowerCase("tr-TR").normalize("NFD").replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function runObservationBot(
  input: SharedExpertBotInput,
  options: ObservationBotOptions,
  botId: ExpertBotId,
  supportedMarkets: ReadonlySet<string>,
): ExpertBotOutput {
  const forecasts: ExpertForecast[] = [];
  const model = options.model;
  if (input.selections.some((selection) => !isRuntimeIssuedMeaningSelection(selection))) {
    return {
      contractVersion: "1", botId, matchId: input.match.matchId,
      generatedAt: options.generatedAt, status: "blocked",
      forecasts: input.selections.map((selection) => blocked(selection, "selection_not_runtime_issued")),
      warnings: ["meaning_selection_provenance_failed"],
    };
  }
  if (!input.selections.some(selection => supportedMarkets.has(selection.marketId))) {
    return { contractVersion: "1", botId, matchId: input.match.matchId,
      generatedAt: options.generatedAt, status: "skipped", reason: "no_supported_statistics_markets", forecasts: [], warnings: [] };
  }
  for (const selection of input.selections) {
    if (!supportedMarkets.has(selection.marketId)) continue;
    if (selection.period === "unknown") {
      forecasts.push(blocked(selection, "unsupported_settlement_time_scope"));
      continue;
    }
    if (model && !model.supportedMarketIds.includes(selection.marketId)) {
      forecasts.push(insufficient(selection, "model_market_not_implemented"));
      continue;
    }
    if (!model || model.calibrationStatus === "unavailable") {
      forecasts.push(insufficient(selection, "validated_model_unavailable"));
      continue;
    }
    if (model.calibrationStatus !== "validated") {
      forecasts.push(blocked(selection, "model_not_calibrated"));
      continue;
    }
    const kickoffMs = Date.parse(input.match.kickoffAt);
    const generatedAtMs = Date.parse(options.generatedAt);
    const sourceCounts = new Map<string, number>();
    for (const source of input.sources) {
      sourceCounts.set(source.sourceId, (sourceCounts.get(source.sourceId) ?? 0) + 1);
    }
    const healthySources = new Set(input.sources.filter((source) => {
      const checkedAt = Date.parse(source.checkedAt);
      return source.status === "available" && sourceCounts.get(source.sourceId) === 1 &&
        Number.isFinite(checkedAt) && checkedAt <= generatedAtMs;
    }).map((source) => source.sourceId));
    const cardRule = CARD_MARKET_RULES[selection.marketId as keyof typeof CARD_MARKET_RULES];
    const expectedMetric = cardRule?.metric ?? STAT_METRIC_BY_MARKET[selection.marketId];
    if (!expectedMetric) {
      forecasts.push(blocked(selection, "market_metric_mapping_missing"));
      continue;
    }
    const normalizedTeam = selection.teamName ? normalizeTeamIdentity(selection.teamName) : "";
    const isTotalTeamSelection = normalizedTeam === "toplam" || normalizedTeam === "genel toplam";
    const fixedTeamSide = FIXED_TEAM_SIDE_BY_MARKET[selection.marketId];
    const selectedTeamId = fixedTeamSide === "home" ? input.match.homeTeamId
      : fixedTeamSide === "away" ? input.match.awayTeamId
      : !selection.teamName || isTotalTeamSelection ? undefined
      : normalizedTeam === normalizeTeamIdentity(input.match.homeTeamName) ? input.match.homeTeamId
      : normalizedTeam === normalizeTeamIdentity(input.match.awayTeamName) ? input.match.awayTeamId
      : undefined;
    if (selection.teamName && !isTotalTeamSelection && !selectedTeamId) {
      forecasts.push(insufficient(selection, "source_team_not_in_exact_match_identity"));
      continue;
    }
    const observations = input.observations.filter((item) => {
      const observedAt = Date.parse(item.observedAt);
      const expectedTeamId = cardRule?.scope === "team"
        ? cardRule.teamId === "home" ? input.match.homeTeamId : input.match.awayTeamId
        : undefined;
      const cardScopeMatches = !cardRule
        ? selectedTeamId ? item.subjectId === selectedTeamId
          : PAIRED_TEAM_MARKET_IDS.has(selection.marketId)
            ? item.teamSide === "home" || item.teamSide === "away"
            : item.subjectId === input.match.homeTeamId || item.subjectId === input.match.awayTeamId
        : cardRule.scope === "paired"
          ? cardSubjectMatches(item, "home") || cardSubjectMatches(item, "away")
          : cardRule.scope === "both_teams"
            ? item.subjectId === (item.teamSide === "home" ? input.match.homeTeamId : input.match.awayTeamId)
            : item.subjectId === expectedTeamId &&
              (item.teamSide === "home" || item.teamSide === "away");
      return item.matchId !== input.match.matchId && item.matchId.trim().length > 0 &&
        cardScopeMatches && item.metric === expectedMetric && periodMatches(selection.period, item.period) &&
        (!cardRule || (item.metricDefinitionId === cardRule.metricDefinitionId && item.unit === cardRule.unit)) &&
        item.authority === "official" && item.completeness === "complete" &&
        Number.isFinite(item.value) && item.value >= 0 &&
        (!cardRule || Number.isInteger(item.value)) &&
        Number.isFinite(observedAt) && Number.isFinite(kickoffMs) &&
        Number.isFinite(generatedAtMs) && observedAt < kickoffMs && observedAt <= generatedAtMs &&
        item.sourceId.trim().length > 0 && healthySources.has(item.sourceId) &&
        item.evidenceId.trim().length > 0 && item.observationId.trim().length > 0 &&
        item.metricDefinitionId.trim().length > 0 && item.unit.trim().length > 0;
    });
    const evidenceCounts = new Map<string, number>();
    const observationCounts = new Map<string, number>();
    for (const item of observations) {
      evidenceCounts.set(item.evidenceId, (evidenceCounts.get(item.evidenceId) ?? 0) + 1);
      observationCounts.set(item.observationId, (observationCounts.get(item.observationId) ?? 0) + 1);
    }
    let acceptedObservations = observations.filter((item) =>
      evidenceCounts.get(item.evidenceId) === 1 && observationCounts.get(item.observationId) === 1,
    );
    if (cardRule?.scope === "paired" || cardRule?.scope === "team") {
      const byHistoricalMatch = new Map<string, ExpertDataObservation[]>();
      for (const item of acceptedObservations) {
        const rows = byHistoricalMatch.get(item.matchId) ?? [];
        rows.push(item);
        byHistoricalMatch.set(item.matchId, rows);
      }
      acceptedObservations = [...byHistoricalMatch.values()].flatMap((rows) => {
        if (cardRule.scope === "team") {
          const expectedTeamId = cardRule.teamId === "home"
            ? input.match.homeTeamId : input.match.awayTeamId;
          return rows.length === 1 && rows[0]!.subjectId === expectedTeamId &&
            (rows[0]!.teamSide === "home" || rows[0]!.teamSide === "away") ? rows : [];
        }
        const homeRows = rows.filter((item) => cardSubjectMatches(item, "home"));
        const awayRows = rows.filter((item) => cardSubjectMatches(item, "away"));
        if (rows.length !== 2 || homeRows.length !== 1 || awayRows.length !== 1 ||
            homeRows[0]!.sourceId !== awayRows[0]!.sourceId ||
            homeRows[0]!.observedAt !== awayRows[0]!.observedAt) return [];
        return rows;
      });
    }
    if (cardRule?.scope === "both_teams") {
      const byHistoricalMatch = new Map<string, ExpertDataObservation[]>();
      for (const item of acceptedObservations) {
        const rows = byHistoricalMatch.get(item.matchId) ?? [];
        rows.push(item);
        byHistoricalMatch.set(item.matchId, rows);
      }
      // Only explicit one-team history rows may feed this comparison market;
      // paired match-total snapshots belong to the separate total-card market.
      const singleTeamRows = [...byHistoricalMatch.values()]
        .filter(rows => rows.length === 1)
        .map(rows => rows[0]!);
      const homeRows = singleTeamRows.filter(item =>
        item.subjectId === input.match.homeTeamId && item.teamSide === "home");
      const awayRows = singleTeamRows.filter(item =>
        item.subjectId === input.match.awayTeamId && item.teamSide === "away");
      acceptedObservations = homeRows.length === 1 && awayRows.length === 1 &&
        homeRows[0]!.sourceId === awayRows[0]!.sourceId &&
        homeRows[0]!.observedAt === awayRows[0]!.observedAt
        ? [...homeRows, ...awayRows] : [];
    }
    if (acceptedObservations.length === 0) {
      forecasts.push(insufficient(selection, "no_complete_official_observations"));
      continue;
    }
    let prediction: ObservationBotPrediction | null;
    try {
      prediction = model.predict({ match: input.match, selection, observations: acceptedObservations });
    } catch {
      forecasts.push(blocked(selection, "model_execution_failed"));
      continue;
    }
    if (prediction === null) {
      forecasts.push(insufficient(selection, "model_declined_insufficient_features"));
      continue;
    }
    const allowedEvidence = new Set(acceptedObservations.map((item) => item.evidenceId));
    const evidenceIds = [...new Set(prediction.evidenceIds)];
    if (evidenceIds.length === 0 || evidenceIds.some((id) => !allowedEvidence.has(id))) {
      forecasts.push(blocked(selection, "model_evidence_not_in_input"));
      continue;
    }
    const cited = acceptedObservations.filter((item) => evidenceIds.includes(item.evidenceId));
    forecasts.push({
      ...meaningSelectionIdentityFields(selection), status: "priced",
      probability: prediction.probability, confidence: prediction.confidence,
      rationaleCodes: prediction.rationaleCodes,
      sourceIds: [...new Set(cited.map((item) => item.sourceId))], evidenceIds,
    });
  }
  const onlyUnsupportedModelMarkets = forecasts.length > 0 &&
    forecasts.every(item => item.status === "insufficient_data" &&
      item.rationaleCodes[0] === "model_market_not_implemented");
  const onlyUnavailableData = forecasts.length > 0 &&
    forecasts.every(item => item.status === "insufficient_data" &&
      item.rationaleCodes[0] !== "model_market_not_implemented");
  if (forecasts.length === 0 || onlyUnavailableData) {
    const reason = forecasts[0]?.rationaleCodes[0] ?? "no_eligible_verified_statistics_markets";
    return { contractVersion: "1", botId, matchId: input.match.matchId,
      generatedAt: options.generatedAt, status: "skipped", reason, forecasts: [],
      warnings: ["statistics_data_not_prediction_ready"] };
  }

  const status = forecasts.length === 0 ? "blocked"
    : forecasts.every((item) => item.status === "priced") ? "complete"
    : forecasts.every((item) => item.status === "blocked") ? "blocked" : "partial";
  const output: ExpertBotOutput = {
    contractVersion: "1", botId, matchId: input.match.matchId,
    generatedAt: options.generatedAt, status, forecasts,
    warnings: model ? [`model:${model.modelId}@${model.modelVersion}`] : ["validated_model_unavailable"],
  };
  const validation = validateExpertBotOutput(input, output);
  if (validation.valid) return output;
  return {
    ...output, status: "blocked",
    forecasts: forecasts.map((item) => blocked(item, validation.errors.join(","))),
    warnings: ["engine_output_validation_failed"],
  };
}

export function runMatchStatisticsBot(input: SharedExpertBotInput, options: ObservationBotOptions): ExpertBotOutput {
  return runObservationBot(input, options, "match-statistics", MATCH_STAT_MARKETS);
}
