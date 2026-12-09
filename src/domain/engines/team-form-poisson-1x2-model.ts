import type {
  GoalResultModel,
  GoalResultModelContext,
  GoalResultModelPrediction,
} from "./goals-and-result-bot.js";
import type { ExpertDataObservation } from "./bot-contracts.js";

const MODEL_ID = "team-form-poisson-1x2";
const MODEL_VERSION = "0.1.0";
const SUPPORTED_MARKET_IDS = ["match-result"] as const;
const MAX_HISTORY = 10;
const MIN_HISTORY = 5;
const MAX_GOALS_RATE = 8;
const SCORE_CEILING = 12;

type GoalMetric = "team_goals_scored" | "team_goals_conceded";

interface HistoricalValue {
  matchId: string;
  observedAt: number;
  value: number;
  evidenceId: string;
  sourceId: string;
  metricDefinitionId: string;
}

function latestValues(
  observations: readonly ExpertDataObservation[],
  teamId: string,
  teamSide: "home" | "away",
  metric: GoalMetric,
  kickoffAt: number,
): HistoricalValue[] | null {
  const byMatch = new Map<string, ExpertDataObservation[]>();

  for (const item of observations) {
    if (
      item.subjectId !== teamId ||
      item.teamSide !== teamSide ||
      item.metric !== metric ||
      (item.period !== "full_time" && item.period !== "match") ||
      item.unit !== "goals" ||
      item.matchId.trim().length === 0 ||
      item.matchId === "" ||
      !Number.isFinite(item.value) ||
      !Number.isInteger(item.value) ||
      item.value < 0 ||
      item.value > 20 ||
      item.authority !== "official" ||
      item.completeness !== "complete" ||
      !item.metricDefinitionId.trim() ||
      !item.evidenceId.trim() ||
      !item.sourceId.trim()
    ) continue;

    const observedAt = Date.parse(item.observedAt);
    if (!Number.isFinite(observedAt) || observedAt >= kickoffAt) continue;
    const rows = byMatch.get(item.matchId) ?? [];
    rows.push(item);
    byMatch.set(item.matchId, rows);
  }

  // Ambiguous duplicate rows for one match are excluded, never averaged.
  const uniqueRows = [...byMatch.entries()]
    .filter(([, rows]) => rows.length === 1)
    .map(([matchId, rows]) => {
      const item = rows[0]!;
      return {
        matchId,
        observedAt: Date.parse(item.observedAt),
        value: item.value,
        evidenceId: item.evidenceId,
        sourceId: item.sourceId,
        metricDefinitionId: item.metricDefinitionId,
      };
    })
    .sort((a, b) => b.observedAt - a.observedAt)
    .slice(0, MAX_HISTORY);

  if (uniqueRows.length < MIN_HISTORY) return null;

  // Do not mix metric definitions that may encode different settlement rules.
  if (new Set(uniqueRows.map((row) => row.metricDefinitionId)).size !== 1) {
    return null;
  }
  return uniqueRows;
}

function poissonProbabilities(lambda: number): number[] | null {
  if (!Number.isFinite(lambda) || lambda < 0 || lambda > MAX_GOALS_RATE) {
    return null;
  }

  const probabilities = new Array<number>(SCORE_CEILING + 1);
  probabilities[0] = Math.exp(-lambda);
  for (let goals = 1; goals <= SCORE_CEILING; goals += 1) {
    probabilities[goals] = probabilities[goals - 1]! * lambda / goals;
  }

  const total = probabilities.reduce((sum, value) => sum + value, 0);
  if (!Number.isFinite(total) || total <= 0) return null;
  return probabilities.map((value) => value / total);
}

function predictionFor(context: GoalResultModelContext): GoalResultModelPrediction | null {
  if (
    context.marketId !== "match-result" ||
    context.line !== undefined ||
    context.threshold !== undefined ||
    context.scoreline !== undefined ||
    !["1", "X", "2"].includes(context.selectionId)
  ) return null;

  const kickoffAt = Date.parse(context.match.kickoffAt);
  if (!Number.isFinite(kickoffAt)) return null;

  const homeScored = latestValues(
    context.observations, context.match.homeTeamId, "home", "team_goals_scored", kickoffAt,
  );
  const awayConceded = latestValues(
    context.observations, context.match.awayTeamId, "away", "team_goals_conceded", kickoffAt,
  );
  const awayScored = latestValues(
    context.observations, context.match.awayTeamId, "away", "team_goals_scored", kickoffAt,
  );
  const homeConceded = latestValues(
    context.observations, context.match.homeTeamId, "home", "team_goals_conceded", kickoffAt,
  );

  if (!homeScored || !awayConceded || !awayScored || !homeConceded) return null;

  const homeLambda = (
    homeScored.reduce((sum, item) => sum + item.value, 0) / homeScored.length +
    awayConceded.reduce((sum, item) => sum + item.value, 0) / awayConceded.length
  ) / 2;
  const awayLambda = (
    awayScored.reduce((sum, item) => sum + item.value, 0) / awayScored.length +
    homeConceded.reduce((sum, item) => sum + item.value, 0) / homeConceded.length
  ) / 2;

  const homeGoals = poissonProbabilities(homeLambda);
  const awayGoals = poissonProbabilities(awayLambda);
  if (!homeGoals || !awayGoals) return null;

  let homeWin = 0;
  let draw = 0;
  let awayWin = 0;
  for (let home = 0; home < homeGoals.length; home += 1) {
    for (let away = 0; away < awayGoals.length; away += 1) {
      const probability = homeGoals[home]! * awayGoals[away]!;
      if (home > away) homeWin += probability;
      else if (home === away) draw += probability;
      else awayWin += probability;
    }
  }

  const probability = context.selectionId === "1"
    ? homeWin
    : context.selectionId === "X"
      ? draw
      : awayWin;
  const sampleSize = Math.min(
    homeScored.length, awayConceded.length, awayScored.length, homeConceded.length,
  );
  const confidence = sampleSize >= 9 ? "high" : sampleSize >= 7 ? "medium" : "low";
  const used = [...homeScored, ...awayConceded, ...awayScored, ...homeConceded];
  const evidenceIds = [...new Set(used.map((item) => item.evidenceId))];

  return {
    probability,
    confidence,
    rationaleCodes: [
      "team_home_attack_last_matches",
      "team_home_defence_last_matches",
      "team_away_attack_last_matches",
      "team_away_defence_last_matches",
      "independent_poisson_score_matrix",
      "experimental_team_form_model",
    ],
    evidenceIds,
  };
}

/**
 * Experimental 1X2-only baseline.
 *
 * It intentionally remains experimental until a reproducible, chronological
 * backtest and probability-calibration report approve this exact implementation.
 * The specialist engine therefore will not publish these forecasts as priced.
 */
export const teamFormPoisson1x2Model: GoalResultModel = {
  modelId: MODEL_ID,
  modelVersion: MODEL_VERSION,
  calibrationStatus: "experimental",
  supportedMarketIds: [...SUPPORTED_MARKET_IDS],
  predict: predictionFor,
};
