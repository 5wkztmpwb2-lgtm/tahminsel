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
 /** Official event feed: whether this player was on the field when the first goal was scored. */
 participatedAtFirstGoal?:boolean;
 /** Official event feed: whether this player was on the field when the final goal was scored. */
 onFieldAtLastGoal?:boolean;
 /** Live event feed: whether this player is currently on the field. */
 currentlyOnField?:boolean;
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
  if(input.marketKind==="first_goal_scorer"||input.marketKind==="last_goal_scorer") {
   return {status:"pending",reason:"First/last-goal player markets use event-specific participation conditions, not a blanket starting-XI rule"};
  }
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
   if(input.marketKind==="first_goal_scorer") {
    if(input.participatedAtFirstGoal===true) return {status:"eligible",reason:"The player was on the field when the first goal was scored"};
    if(input.participatedAtFirstGoal===false) return {status:"void_at_1_00",reason:"The player was not on the field when the first goal was scored"};
    return {status:"pending",reason:"Wait for the first-goal event and official player participation chronology"};
   }
   if(input.marketKind==="last_goal_scorer") {
    if(input.currentlyOnField===true) return {status:"eligible",reason:"The player is on the field and remains eligible for the eventual final goal"};
    if(input.currentlyOnField===false) return {status:"void_at_1_00",reason:"The player has left the field before the eventual final goal"};
    return {status:"blocked",reason:"Current on-field status is unknown"};
   }
   return {status:"eligible",reason:"The player has participated in the live match; live player-market rules do not require a starting-XI place"};
  }
  if(input.participation==="unknown") return {status:"blocked",reason:"Player participation is unknown; do not infer live-market eligibility"};
  return {status:"pending",reason:"The match is live and the selected player has not appeared yet; wait for participation or full-time"};
 }
 if(input.participation==="starting_lineup"||input.participation==="substitute_played") {
  if(input.marketKind==="first_goal_scorer") {
   if(input.participatedAtFirstGoal===true) return {status:"eligible",reason:"The player was on the field when the first goal was scored"};
   if(input.participatedAtFirstGoal===false) return {status:"void_at_1_00",reason:"The player was not on the field when the first goal was scored"};
   return {status:"blocked",reason:"Official first-goal and substitution chronology is required"};
  }
  if(input.marketKind==="last_goal_scorer") {
   if(input.onFieldAtLastGoal===true) return {status:"eligible",reason:"The player was on the field when the final goal was scored"};
   if(input.onFieldAtLastGoal===false) return {status:"void_at_1_00",reason:"The player was not on the field when the final goal was scored"};
   return {status:"blocked",reason:"Official final-goal and substitution chronology is required"};
  }
  return {status:"eligible",reason:"The player participated and no documented invalidation condition was established"};
 }
 if(input.participation==="not_appeared") {
  return {status:"void_at_1_00",reason:"The selected player did not participate in the completed match"};
 }
 return {status:"blocked",reason:"Final player participation is unknown; official lineup/substitution evidence is required"};
}
