export type ResultCode = "1" | "X" | "2";
export type BinaryCode = "yes" | "no";

export interface FootballScoreSnapshot {
  halfTimeHome: number;
  halfTimeAway: number;
  fullTimeHome: number;
  fullTimeAway: number;
}

export type SettlementResult =
  | { status: "settled"; winningSelectionId: string }
  | { status: "invalid"; reason: string };

function validScore(score: FootballScoreSnapshot): boolean {
  return Object.values(score).every((value) => Number.isInteger(value) && value >= 0)
    && score.fullTimeHome >= score.halfTimeHome
    && score.fullTimeAway >= score.halfTimeAway;
}

function resultCode(home: number, away: number): ResultCode {
  if (home > away) return "1";
  if (home < away) return "2";
  return "X";
}

/** Settles only the score-based selection outcome; void/postponement rules are separate. */
export function settleHalfTimeFullTime(score: FootballScoreSnapshot): SettlementResult {
  if (!validScore(score)) return { status: "invalid", reason: "Invalid or inconsistent score snapshot" };
  const firstHalf = resultCode(score.halfTimeHome, score.halfTimeAway);
  const fullTime = resultCode(score.fullTimeHome, score.fullTimeAway);
  return { status: "settled", winningSelectionId: `${firstHalf}-${fullTime}` };
}

/** Both teams must have scored during the first half for first-half BTTS=Yes. */
export function settleFirstHalfResultAndBtts(score: FootballScoreSnapshot): SettlementResult {
  if (!validScore(score)) return { status: "invalid", reason: "Invalid or inconsistent score snapshot" };
  const firstHalf = resultCode(score.halfTimeHome, score.halfTimeAway);
  const btts: BinaryCode = score.halfTimeHome > 0 && score.halfTimeAway > 0 ? "yes" : "no";
  return { status: "settled", winningSelectionId: `${firstHalf}-${btts}` };
}

/**
 * The iddaa help definition for first-half "Other" covers unlisted scores and any
 * first-half score where either side reaches at least three goals. The exact listed
 * score set is feed-specific and must be supplied by the caller.
 */
export function settleFirstHalfExactOrOther(
  score: FootballScoreSnapshot,
  listedScoreIds: ReadonlySet<string>
): SettlementResult {
  if (!validScore(score)) return { status: "invalid", reason: "Invalid or inconsistent score snapshot" };
  const exactId = `${score.halfTimeHome}-${score.halfTimeAway}`;
  if (score.halfTimeHome >= 3 || score.halfTimeAway >= 3 || !listedScoreIds.has(exactId)) {
    return { status: "settled", winningSelectionId: "other" };
  }
  return { status: "settled", winningSelectionId: exactId };
}

/** Each team must score in each half; second-half goals are full-time minus half-time. */
export function settleBothTeamsScoreInBothHalves(score: FootballScoreSnapshot): SettlementResult {
  if (!validScore(score)) return { status: "invalid", reason: "Invalid or inconsistent score snapshot" };
  const firstHalf = score.halfTimeHome > 0 && score.halfTimeAway > 0;
  const secondHalfHome = score.fullTimeHome - score.halfTimeHome;
  const secondHalfAway = score.fullTimeAway - score.halfTimeAway;
  const secondHalf = secondHalfHome > 0 && secondHalfAway > 0;
  return { status: "settled", winningSelectionId: firstHalf && secondHalf ? "yes" : "no" };
}
