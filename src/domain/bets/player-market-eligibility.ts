export type PlayerMarketOperator="iddaa"|"bilyoner"|"nesine"|"oley"|"misli";
export type PlayerMarketPhase="pre_match"|"live";
export type PlayerMarketKind="standard"|"first_goal_scorer"|"last_goal_scorer"|"special";
export type PlayerParticipation="starting_lineup"|"substitute_played"|"not_appeared"|"unknown";
export type PlayerMatchState="scheduled"|"in_progress"|"completed";

export type PlayerMarketEligibility =
 | {status:"eligible";reason:string}
 | {status:"pending";reason:string}
 | {status:"void_at_1_00";reason:string}
 | {status:"blocked";reason:string};

export interface PlayerMarketEligibilityInput {
 operator:PlayerMarketOperator;
 productScope:"confirmed_documented_football_player_market"|"unknown"|"other";
 phase:PlayerMarketPhase;
 marketKind:PlayerMarketKind;
 matchState:PlayerMatchState;
 participation:PlayerParticipation;
 /** True only when the official event chronology confirms this player entered after the first goal. */
 enteredAfterFirstGoal?:boolean;
 /** True only when the official event chronology confirms this player was substituted off before the final goal. */
 substitutedOffBeforeLastGoal?:boolean;
}

/**
 * Eligibility gate based only on published iddaa and Bilyoner football player-market help.
 * It does not decide whether the player achieved the statistical outcome.
 * Other operators remain blocked until their own player-market terms are verified.
 */
export function decidePlayerMarketEligibility(input:PlayerMarketEligibilityInput):PlayerMarketEligibility {
 if(input.productScope!=="confirmed_documented_football_player_market") {
  return {status:"blocked",reason:"The operator's football player-market product scope is not confirmed"};
 }
 if(input.operator!=="iddaa"&&input.operator!=="bilyoner") {
  return {status:"blocked",reason:"No verified player-market eligibility profile exists for this operator"};
 }
 if(input.phase==="pre_match") {
  if(input.matchState==="completed") return {status:"blocked",reason:"A pre-match selection cannot be newly assessed after completion"};
  if(input.participation==="starting_lineup") return {status:"eligible",reason:"The player was confirmed in the starting XI for a pre-match player market"};
  if(input.participation==="substitute_played"||input.participation==="not_appeared") {
   return {status:"void_at_1_00",reason:"Published pre-match player-market terms require the selected player to start in the first XI"};
  }
  return {status:"pending",reason:"Wait for confirmed starting lineups before assessing pre-match player-market validity"};
 }
 if(input.matchState==="scheduled") {
  return {status:"blocked",reason:"A live player market cannot be assessed before the match starts"};
 }
 if(input.matchState==="in_progress") {
  if(input.participation==="starting_lineup"||input.participation==="substitute_played") {
   if(input.marketKind==="first_goal_scorer"&&input.enteredAfterFirstGoal===true) {
    return {status:"void_at_1_00",reason:"The player entered after the first goal had already been scored"};
   }
   return {status:"eligible",reason:"The player has participated in the live match; live player-market rules do not require a starting-XI place"};
  }
  if(input.participation==="unknown") return {status:"blocked",reason:"Player participation is unknown; do not infer live-market eligibility"};
  return {status:"pending",reason:"The match is live and the selected player has not appeared yet; wait for participation or full-time"};
 }
 if(input.participation==="starting_lineup"||input.participation==="substitute_played") {
  if(input.marketKind==="first_goal_scorer"&&input.enteredAfterFirstGoal===true) {
   return {status:"void_at_1_00",reason:"The player entered after the first goal had already been scored"};
  }
  if(input.marketKind==="last_goal_scorer"&&input.substitutedOffBeforeLastGoal===true) {
   return {status:"void_at_1_00",reason:"The player left the field before the final goal was scored"};
  }
  return {status:"eligible",reason:"The player participated and no documented first/last-goal invalidation condition was established"};
 }
 if(input.participation==="not_appeared") {
  return {status:"void_at_1_00",reason:"The selected player did not participate in the completed match"};
 }
 return {status:"blocked",reason:"Final player participation is unknown; official lineup/substitution evidence is required"};
}
