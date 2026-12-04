import {
  decidePlayerMarketEligibility,
  type PlayerMarketEligibility,
  type PlayerMarketEligibilityInput
} from "./player-market-eligibility.js";
import {
  decidePlayerMarketTimeWindow,
  type PlayerMarketTimeDecision,
  type PlayerMarketTimeKey
} from "./player-market-time-window.js";

export type PlayerMarketAssessment = {
  status: PlayerMarketEligibility["status"];
  eligibility: PlayerMarketEligibility;
  timeWindow: PlayerMarketTimeDecision;
};

/**
 * Combined fail-closed gate for player-market assessment.
 * A player can only proceed when both participation rules and the exact
 * operator/phase/market event period are documented and satisfied.
 */
export function decidePlayerMarketAssessment(
  input: PlayerMarketEligibilityInput & { market: PlayerMarketTimeKey | string }
): PlayerMarketAssessment {
  const eligibility = decidePlayerMarketEligibility(input);
  const timeWindow = decidePlayerMarketTimeWindow({
    operator: input.operator,
    phase: input.phase,
    market: input.market
  });

  if (timeWindow.status === "unknown") {
    return {
      status: "blocked",
      eligibility,
      timeWindow
    };
  }

  return {
    status: eligibility.status,
    eligibility,
    timeWindow
  };
}
