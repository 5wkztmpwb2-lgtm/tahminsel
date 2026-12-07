import type {
  GoalResultModel,
  GoalResultModelContext,
  GoalResultModelPrediction,
} from "./goals-and-result-bot.js";
import type { ObservationAuthority } from "./bot-contracts.js";

const GOALS_FOR = "team_goals_scored";
const GOALS_AGAINST = "team_goals_conceded";
const MINIMUM_MATCHES_PER_SERIES = 5;
const MAX_GOALS = 50;

interface GoalRates {
  homeExpected: number;
  awayExpected: number;
  evidenceIds: readonly string[];
  sampleSize: number;
}

function isEligibleGoalObservation(
  observation: GoalResultModelContext["observations"][number],
  teamId: string,
  allowedAuthorities: ReadonlySet<ObservationAuthority>,
): boolean {
  return observation.subjectId === teamId &&
    (observation.metric === GOALS_FOR || observation.metric === GOALS_AGAINST) &&
    observation.period === "full_time" &&
    observation.unit === "goals" &&
    allowedAuthorities.has(observation.authority) &&
    observation.completeness === "complete" &&
    Number.isInteger(observation.value) &&
    observation.value >= 0 &&
    observation.value <= 20;
}

function mean(values: readonly number[]): number | null {
  if (values.length < MINIMUM_MATCHES_PER_SERIES) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function deriveGoalRates(context: GoalResultModelContext, allowedAuthorities: ReadonlySet<ObservationAuthority>): GoalRates | null {
  const { homeTeamId, awayTeamId, kickoffAt, matchId } = context.match;
  const kickoffMs = Date.parse(kickoffAt);
  if (!Number.isFinite(kickoffMs) || !homeTeamId || !awayTeamId || homeTeamId === awayTeamId) {
    return null;
  }

  const validHistory = context.observations.filter((observation) => {
    const observedAt = Date.parse(observation.observedAt);
    return observation.matchId !== matchId &&
      observation.matchId.trim().length > 0 &&
      Number.isFinite(observedAt) &&
      observedAt < kickoffMs &&
      (isEligibleGoalObservation(observation, homeTeamId, allowedAuthorities) ||
        isEligibleGoalObservation(observation, awayTeamId, allowedAuthorities)) &&
      observation.sourceId.trim().length > 0 &&
      observation.evidenceId.trim().length > 0;
  });

  const teamValues = (teamId: string, metric: string) => {
    const byMatch = new Map<string, (typeof validHistory)[number]>();
    const rows = validHistory
      .filter((item) => item.subjectId === teamId && item.metric === metric)
      .sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt));

    for (const item of rows) {
      const existing = byMatch.get(item.matchId);
      if (existing && existing.value !== item.value) return null;
      if (!existing) byMatch.set(item.matchId, item);
    }
    return [...byMatch.values()].slice(0, 10);
  };

  const homeScored = teamValues(homeTeamId, GOALS_FOR);
  const homeConceded = teamValues(homeTeamId, GOALS_AGAINST);
  const awayScored = teamValues(awayTeamId, GOALS_FOR);
  const awayConceded = teamValues(awayTeamId, GOALS_AGAINST);
  if (!homeScored || !homeConceded || !awayScored || !awayConceded) return null;

  const homeAttack = mean(homeScored.map((item) => item.value));
  const homeDefence = mean(homeConceded.map((item) => item.value));
  const awayAttack = mean(awayScored.map((item) => item.value));
  const awayDefence = mean(awayConceded.map((item) => item.value));

  if (homeAttack === null || homeDefence === null ||
      awayAttack === null || awayDefence === null) return null;

  const evidenceIds = [
    ...homeScored,
    ...homeConceded,
    ...awayScored,
    ...awayConceded,
  ].map((item) => item.evidenceId);

  return {
    homeExpected: Math.max(0.05, (homeAttack + awayDefence) / 2),
    awayExpected: Math.max(0.05, (awayAttack + homeDefence) / 2),
    evidenceIds: [...new Set(evidenceIds)],
    sampleSize: Math.min(homeScored.length, homeConceded.length, awayScored.length, awayConceded.length),
  };
}

function poisson(lambda: number): number[] {
  const probabilities = [Math.exp(-lambda)];
  for (let goals = 1; goals <= MAX_GOALS; goals += 1) {
    probabilities.push((probabilities[goals - 1]! * lambda) / goals);
  }
  const mass = probabilities.reduce((sum, value) => sum + value, 0);
  return probabilities.map((value) => value / mass);
}

function calculateProbability(
  homeExpected: number,
  awayExpected: number,
  marketId: string,
  selectionId: string,
): number | null {
  const home = poisson(homeExpected);
  const away = poisson(awayExpected);
  let probability = 0;

  if (marketId === "match-result") {
    if (selectionId !== "1" && selectionId !== "0" && selectionId !== "X" && selectionId !== "2") return null;
    for (let h = 0; h <= MAX_GOALS; h += 1) {
      for (let a = 0; a <= MAX_GOALS; a += 1) {
        if ((selectionId === "1" && h > a) ||
            ((selectionId === "0" || selectionId === "X") && h === a) ||
            (selectionId === "2" && h < a)) {
          probability += home[h]! * away[a]!;
        }
      }
    }
    return probability;
  }

  if (marketId === "both-teams-to-score") {
    if (selectionId !== "yes" && selectionId !== "no") return null;
    const bothScore = (1 - home[0]!) * (1 - away[0]!);
    return selectionId === "yes" ? bothScore : 1 - bothScore;
  }

  if (marketId === "total-goals-over-under") {
    const match = /^(over|under):(\d+\.5)$/.exec(selectionId);
    if (!match) return null;
    const line = Number(match[2]);
    if (!Number.isFinite(line) || line < 0.5 || line > 8.5) return null;
    for (let h = 0; h <= MAX_GOALS; h += 1) {
      for (let a = 0; a <= MAX_GOALS; a += 1) {
        const total = h + a;
        if ((match[1] === "over" && total > line) ||
            (match[1] === "under" && total < line)) {
          probability += home[h]! * away[a]!;
        }
      }
    }
    return probability;
  }

  return null;
}

export interface ExperimentalPoissonGoalsOptions {
  /** Defaults to official-only; secondary is opt-in for diagnostic previews, never production forecasts. */
  allowedAuthorities?: readonly ObservationAuthority[];
}

/**
 * An intentionally experimental independent-Poisson baseline.
 * It is useful for pipeline and backtest development, but must not be enabled
 * for production pricing until out-of-sample calibration is independently
 * demonstrated and the model's calibration status is explicitly upgraded.
 */
export function createExperimentalPoissonGoalsModel(
  options: ExperimentalPoissonGoalsOptions = {},
): GoalResultModel {
  const allowedAuthorities = new Set<ObservationAuthority>(options.allowedAuthorities ?? ["official"]);
  if (allowedAuthorities.size === 0 || [...allowedAuthorities].some(value => value !== "official" && value !== "secondary")) {
    throw new Error("At least one valid observation authority is required");
  }
  return {
    modelId: "independent-poisson-goals",
    modelVersion: "1.0.0",
    calibrationStatus: "experimental",
    supportedMarketIds: [
      "match-result",
      "both-teams-to-score",
      "total-goals-over-under",
    ],
    predict(context: GoalResultModelContext): GoalResultModelPrediction | null {
      const rates = deriveGoalRates(context, allowedAuthorities);
      if (!rates) return null;

      const probability = calculateProbability(
        rates.homeExpected,
        rates.awayExpected,
        context.marketId,
        context.selectionId,
      );
      if (probability === null || !Number.isFinite(probability)) return null;

      return {
        probability: Math.min(1, Math.max(0, probability)),
        confidence: "low",
        rationaleCodes: [
          "independent_poisson_baseline",
          `last_five_to_ten_complete_${[...allowedAuthorities].join("_and_")}_team_goal_samples`,
          `sample_size_${rates.sampleSize}`,
        ],
        evidenceIds: rates.evidenceIds,
      };
    },
  };
}
