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
    observation.teamSide === teamSide &&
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

  // A match with duplicate rows is ambiguous and is excluded in full.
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

  if (series.length < MINIMUM_MATCHES_PER_SERIES) return null;
  if (new Set(series.map(row => row.metricDefinitionId)).size !== 1 ||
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

  // Venue-specific history: home team's home games and away team's away games.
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
    probabilities.push((probabilities[goals - 1]! * lambda) / goals);
  }
  const mass = probabilities.reduce((sum, value) => sum + value, 0);
  return probabilities.map(value => value / mass);
}

function matchResultProbability(homeExpected: number, awayExpected: number, selectionId: string): number | null {
  if (!["1", "0", "X", "2"].includes(selectionId)) return null;
  const home = poisson(homeExpected);
  const away = poisson(awayExpected);
  let probability = 0;

  for (let h = 0; h <= MAX_GOALS; h += 1) {
    for (let a = 0; a <= MAX_GOALS; a += 1) {
      if ((selectionId === "1" && h > a) ||
          ((selectionId === "0" || selectionId === "X") && h === a) ||
          (selectionId === "2" && h < a)) {
        probability += home[h]! * away[a]!;
      }
    }
  }
  return Number.isFinite(probability) ? probability : null;
}

export interface ExperimentalPoissonGoalsOptions {
  /** Defaults to official-only; secondary is opt-in for diagnostic archive previews. */
  allowedAuthorities?: readonly ObservationAuthority[];
}

/**
 * Experimental venue-split independent-Poisson model.
 * Only 1X2 is exposed: the current chronological backtest improved 1X2 Brier
 * score but did not improve BTTS or O/U 2.5. This model remains experimental
 * until an independent calibration report validates the exact implementation.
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
    modelId: "venue-split-independent-poisson-1x2",
    modelVersion: "1.1.0",
    calibrationStatus: "experimental",
    supportedMarketIds: ["match-result"],
    predict(context: GoalResultModelContext): GoalResultModelPrediction | null {
      if (context.marketId !== "match-result" ||
          context.line !== undefined || context.threshold !== undefined ||
          context.scoreline !== undefined) return null;

      const rates = deriveGoalRates(context, allowedAuthorities);
      if (!rates) return null;

      const probability = matchResultProbability(
        rates.homeExpected, rates.awayExpected, context.selectionId,
      );
      if (probability === null) return null;

      return {
        probability: Math.min(1, Math.max(0, probability)),
        confidence: "low",
        rationaleCodes: [
          "venue_split_independent_poisson",
          "home_team_home_match_history",
          "away_team_away_match_history",
          `five_to_ten_complete_${[...allowedAuthorities].join("_and_")}_team_goal_samples`,
          `sample_size_${rates.sampleSize}`,
        ],
        evidenceIds: rates.evidenceIds,
      };
    },
  };
}
