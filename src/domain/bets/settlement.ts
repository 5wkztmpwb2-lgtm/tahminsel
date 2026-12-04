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
