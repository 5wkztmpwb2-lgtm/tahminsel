export type Bookmaker = "nesine" | "iddaa" | "bilyoner" | "oley" | "misli";
export type VerificationStatus = "unverified" | "verified" | "conflicted";
export type MarketFamily =
  | "match_result" | "double_chance" | "half_time_full_time" | "half_result_and_btts"
  | "both_teams_to_score" | "goals" | "half_goals" | "other_score"
  | "corners" | "cards" | "offsides" | "shots" | "throw_ins"
  | "fouls" | "passes" | "possession" | "player_stats" | "var" | "goal_method" | "goal_time" | "odd_even" | "team_stats" | "team_goals" | "first_last_goal" | "match_events" | "live_match";
export interface RuleEvidence {
  bookmaker: Bookmaker; sourceUrl: string; checkedAt: string; sourceVersion?: string; notes?: string;
}
export interface CanonicalSelection {
  id: string; labelTr: string; verification: VerificationStatus; evidence: RuleEvidence[];
}
export interface CanonicalMarket {
  id: string; family: MarketFamily; labelTr: string; selections: CanonicalSelection[]; verification: VerificationStatus; evidence?: RuleEvidence[];
  /** Dynamic market value: European half lines, European handicaps, or exact integer ordinals (e.g. Nth goal). */
  linePolicy?: "european_half" | "european_handicap" | "european_half_handicap" | "integer";
  /** Explicit operator settlement semantics; never inferred from a market label. */
  settlementPolicy?: "iddaa_card_count" | "nesine_card_points";
  /** Reusable semantic outcomes for dynamic thresholds or player-name selections; numeric thresholds arrive separately only for threshold models. */
  selectionTemplates?: CanonicalSelection[];
  /** Dynamic operator choices: reusable over/under line outcomes, numeric threshold models, or player-name selections. */
  selectionModel?: "team_or_total_threshold" | "team_threshold" | "match_threshold" | "percentage_threshold" | "player_threshold" | "player_selection" | "over_under_line" | "handicap_result" | "both_halves_over_under" | "match_yes_no";
  thresholdPolicy?: "integer_at_least" | "percentage_point";
  /** Official settlement clock; the provider may expose a different period only with separate evidence. */
  timeScope?: "regulation_90_plus_stoppage" | "first_half_plus_stoppage" | "second_half_plus_stoppage" | "first_half_added_time_only" | "second_half_added_time_only" | "half_time_interval_only" | "remaining_match_only" | "pre_match_only" | "regulation_plus_extra_time" | "extra_time_only" | "regulation_plus_extra_time_and_shootout" | "penalty_shootout_only";
}
export interface SourceMarketLabel {
  bookmaker: Bookmaker; rawMarketName: string; rawSelectionName: string;
  marketId: string; selectionId: string; verification: VerificationStatus; evidence: RuleEvidence[];
  /** Optional exact market line/ordinal, validated against the canonical linePolicy. */
  line?: number;
  /** Dynamic numeric threshold for threshold-model markets; never treated as an Asian/European line. */
  threshold?: number;
  /** Separate European half-goal lines; never collapsed into one match line. */
  firstHalfLine?: number;
  secondHalfLine?: number;
}
export type ComboMetric = "goals" | "corners" | "cards" | "shots" | "shots_on_target" | "goal_kicks" | "throw_ins" | "fouls";
export interface ComboCondition {
  metric: ComboMetric;
  scope: "match" | "team";
  teamName?: string;
  threshold: number;
  operator: "at_least";
  sourceLabel: string;
}
export interface MarketMappingResult {
  status: "matched" | "unknown" | "conflicted";
  marketId?: string;
  selectionId?: string;
  line?: number;
  threshold?: number;
  firstHalfLine?: number;
  secondHalfLine?: number;
  /** Exact participant captured from a verified dynamic player-selection template. */
  participantName?: string;
  /** Exact team captured from a verified dynamic team-threshold template. */
  teamName?: string;
  /** Exact score captured from a verified dynamic score template. */
  scoreline?: string;
  /** Parsed minute interval from an exact Nesine special-market label. */
  timeWindow?: { startMinute: number; endMinute: number };
  /** Parsed conjunction of verified conditions in a Nesine match-combo selection. */
  comboConditions?: readonly ComboCondition[];
  reason?: string;
}
