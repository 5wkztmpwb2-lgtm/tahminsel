import type {
  GoalResultModel,
  GoalResultModelContext,
  GoalResultModelPrediction,
} from "./goals-and-result-bot.js";
import type { ObservationAuthority } from "./bot-contracts.js";

const GOALS_FOR = "team_goals_scored";
const GOALS_AGAINST = "team_goals_conceded";
const MINIMUM_MATCHES_PER_SERIES = 5;
const MAX_MATCHES_PER_SERIES = 10;
const MAX_GOALS = 50;
const MAX_EXPECTED_GOALS = 8;
const SUPPORTED_MARKETS = [
  "match-result",
  "both-teams-to-score",
  "total-goals-over-under",
  "match-score",
] as const;

interface HistoricalGoalValue {
  matchId: string;
  observedAt: number;
  value: number;
  evidenceId: string;
  observationId: string;
  metricDefinitionId: string;
}

interface GoalRates {
  homeExpected: number;
  awayExpected: number;
  evidenceIds: readonly string[];
  sampleSize: number;
}

function isEligibleGoalObservation(
  observation: GoalResultModelContext["observations"][number],
  teamId: string,
  teamSide: "home" | "away",
  metric: typeof GOALS_FOR | typeof GOALS_AGAINST,
  allowedAuthorities: ReadonlySet<ObservationAuthority>,
): boolean {
  return observation.subjectId === teamId &&
    (observation.teamSide === undefined || observation.teamSide === teamSide) &&
    observation.metric === metric &&
    observation.period === "full_time" &&
    observation.unit === "goals" &&
    allowedAuthorities.has(observation.authority) &&
    observation.completeness === "complete" &&
    Number.isInteger(observation.value) &&
    observation.value >= 0 &&
    observation.value <= 20 &&
    observation.metricDefinitionId.trim().length > 0 &&
    observation.observationId.trim().length > 0 &&
    observation.evidenceId.trim().length > 0 &&
    observation.sourceId.trim().length > 0;
}

function latestTeamSeries(
  context: GoalResultModelContext,
  teamId: string,
  teamSide: "home" | "away",
  metric: typeof GOALS_FOR | typeof GOALS_AGAINST,
  kickoffMs: number,
  allowedAuthorities: ReadonlySet<ObservationAuthority>,
): HistoricalGoalValue[] | null {
  const byMatch = new Map<string, GoalResultModelContext["observations"][number][]>();

  for (const observation of context.observations) {
    if (!isEligibleGoalObservation(observation, teamId, teamSide, metric, allowedAuthorities) ||
        observation.matchId === context.match.matchId ||
        observation.matchId.trim().length === 0) continue;

    const observedAt = Date.parse(observation.observedAt);
    if (!Number.isFinite(observedAt) || observedAt >= kickoffMs) continue;
    const rows = byMatch.get(observation.matchId) ?? [];
    rows.push(observation);
    byMatch.set(observation.matchId, rows);
  }

  // Ambiguous duplicate rows for one match are excluded, never averaged.
  const series = [...byMatch.entries()]
    .filter(([, rows]) => rows.length === 1)
    .map(([matchId, rows]) => {
      const row = rows[0]!;
      return {
        matchId,
        observedAt: Date.parse(row.observedAt),
        value: row.value,
        evidenceId: row.evidenceId,
        observationId: row.observationId,
        metricDefinitionId: row.metricDefinitionId,
      };
    })
    .sort((a, b) => b.observedAt - a.observedAt)
    .slice(0, MAX_MATCHES_PER_SERIES);

  if (series.length < MINIMUM_MATCHES_PER_SERIES ||
      new Set(series.map(row => row.metricDefinitionId)).size !== 1 ||
      new Set(series.map(row => row.evidenceId)).size !== series.length ||
      new Set(series.map(row => row.observationId)).size !== series.length) return null;
  return series;
}

function mean(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function deriveGoalRates(
  context: GoalResultModelContext,
  allowedAuthorities: ReadonlySet<ObservationAuthority>,
): GoalRates | null {
  const { homeTeamId, awayTeamId, kickoffAt, matchId } = context.match;
  const kickoffMs = Date.parse(kickoffAt);
  if (!Number.isFinite(kickoffMs) || !homeTeamId || !awayTeamId ||
      homeTeamId === awayTeamId || !matchId.trim()) return null;

  const homeScored = latestTeamSeries(context, homeTeamId, "home", GOALS_FOR, kickoffMs, allowedAuthorities);
  const homeConceded = latestTeamSeries(context, homeTeamId, "home", GOALS_AGAINST, kickoffMs, allowedAuthorities);
  const awayScored = latestTeamSeries(context, awayTeamId, "away", GOALS_FOR, kickoffMs, allowedAuthorities);
  const awayConceded = latestTeamSeries(context, awayTeamId, "away", GOALS_AGAINST, kickoffMs, allowedAuthorities);
  if (!homeScored || !homeConceded || !awayScored || !awayConceded) return null;

  const homeExpected = (mean(homeScored.map(row => row.value)) +
    mean(awayConceded.map(row => row.value))) / 2;
  const awayExpected = (mean(awayScored.map(row => row.value)) +
    mean(homeConceded.map(row => row.value))) / 2;
  if (!Number.isFinite(homeExpected) || !Number.isFinite(awayExpected) ||
      homeExpected < 0 || awayExpected < 0 ||
      homeExpected > MAX_EXPECTED_GOALS || awayExpected > MAX_EXPECTED_GOALS) return null;

  const used = [...homeScored, ...homeConceded, ...awayScored, ...awayConceded];
  return {
    homeExpected,
    awayExpected,
    evidenceIds: [...new Set(used.map(row => row.evidenceId))],
    sampleSize: Math.min(homeScored.length, homeConceded.length, awayScored.length, awayConceded.length),
  };
}

function poisson(lambda: number): number[] {
  const probabilities = [Math.exp(-lambda)];
  for (let goals = 1; goals <= MAX_GOALS; goals += 1) {
    probabilities.push(probabilities[goals - 1]! * lambda / goals);
  }
  const mass = probabilities.reduce((sum, value) => sum + value, 0);
  return probabilities.map(value => value / mass);
}

function resultProbability(home: readonly number[], away: readonly number[], selectionId: string): number | null {
  if (!["1", "0", "X", "2"].includes(selectionId)) return null;
  let probability = 0;
  for (let h = 0; h < home.length; h += 1) {
    for (let a = 0; a < away.length; a += 1) {
      if ((selectionId === "1" && h > a) ||
          ((selectionId === "0" || selectionId === "X") && h === a) ||
          (selectionId === "2" && h < a)) probability += home[h]! * away[a]!;
    }
  }
  return probability;
}

function goalsMarketProbability(
  home: readonly number[],
  away: readonly number[],
  context: GoalResultModelContext,
): number | null {
  if (context.marketId === "match-score") {
    // Exact score is a joint probability, not a winner/BTTS proxy.
    // "other" is intentionally not guessed because its bucket depends on
    // the provider's exact published score list.
    const score = /^(\\d{1,2}):(\\d{1,2})$/.exec(context.scoreline ?? "");
    if (!score || context.line !== undefined || context.threshold !== undefined) return null;
    const homeGoals = Number(score[1]);
    const awayGoals = Number(score[2]);
    if (homeGoals >= home.length || awayGoals >= away.length) return 0;
    return home[homeGoals]! * away[awayGoals]!;
  }

  if (context.marketId === "both-teams-to-score") {
    if (context.selectionId !== "yes" && context.selectionId !== "no") return null;
    const bothScore = (1 - home[0]!) * (1 - away[0]!);
    return context.selectionId === "yes" ? bothScore : 1 - bothScore;
  }

  if (context.marketId !== "total-goals-over-under") return null;
  const parsed = /^(over|under)(?::(\d+\.5))?$/.exec(context.selectionId);
  if (!parsed) return null;
  const line = context.line ?? (parsed[2] ? Number(parsed[2]) : NaN);
  if (!Number.isFinite(line) || line < 0.5 || line > 10.5 ||
      Math.abs(line * 2 - Math.round(line * 2)) > 1e-9 ||
      Math.abs(line - Math.floor(line) - 0.5) > 1e-9) return null;

  let probability = 0;
  for (let h = 0; h < home.length; h += 1) {
    for (let a = 0; a < away.length; a += 1) {
      const total = h + a;
      if ((parsed[1] === "over" && total > line) ||
          (parsed[1] === "under" && total < line)) probability += home[h]! * away[a]!;
    }
  }
  return probability;
}

export interface ExperimentalPoissonGoalsOptions {
  /** Defaults to official-only; secondary is opt-in for diagnostic archive previews. */
  allowedAuthorities?: readonly ObservationAuthority[];
}

/**
 * Experimental independent-Poisson baseline for match result, exact score,
 * BTTS and European half-goal totals. It is deliberately not calibrated for production.
 */
export function createExperimentalPoissonGoalsModel(
  options: ExperimentalPoissonGoalsOptions = {},
): GoalResultModel {
  const allowedAuthorities = new Set<ObservationAuthority>(options.allowedAuthorities ?? ["official"]);
  if (allowedAuthorities.size === 0 ||
      [...allowedAuthorities].some(value => value !== "official" && value !== "secondary")) {
    throw new Error("At least one valid observation authority is required");
  }

  return {
    modelId: "team-form-independent-poisson",
    modelVersion: "1.2.0",
    calibrationStatus: "experimental",
    supportedMarketIds: [...SUPPORTED_MARKETS],
    predict(context: GoalResultModelContext): GoalResultModelPrediction | null {
      if (!SUPPORTED_MARKETS.includes(context.marketId as typeof SUPPORTED_MARKETS[number])) return null;
      if (context.marketId === "match-result" &&
          (context.line !== undefined || context.threshold !== undefined || context.scoreline !== undefined)) return null;
      if (context.marketId === "both-teams-to-score" &&
          (context.line !== undefined || context.threshold !== undefined || context.scoreline !== undefined)) return null;
      if (context.marketId === "match-score" &&
          (!context.scoreline || context.line !== undefined || context.threshold !== undefined)) return null;

      const rates = deriveGoalRates(context, allowedAuthorities);
      if (!rates) return null;
      const home = poisson(rates.homeExpected);
      const away = poisson(rates.awayExpected);
      const probability = context.marketId === "match-result"
        ? resultProbability(home, away, context.selectionId)
        : goalsMarketProbability(home, away, context);
      if (probability === null || !Number.isFinite(probability)) return null;

      return {
        probability: Math.min(1, Math.max(0, probability)),
        confidence: "low",
        rationaleCodes: [
          "independent_poisson_baseline",
          "team_recent_attack_history",
          "team_recent_defence_history",
          `five_to_ten_complete_${[...allowedAuthorities].join("_and_")}_team_goal_samples`,
          `sample_size_${rates.sampleSize}`,
          "experimental_not_calibrated_for_production",
        ],
        evidenceIds: rates.evidenceIds,
      };
    },
  };
}
