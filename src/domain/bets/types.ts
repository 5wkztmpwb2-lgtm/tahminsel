export type Bookmaker = "nesine" | "iddaa" | "bilyoner" | "oley" | "misli";

export type VerificationStatus = "unverified" | "verified" | "conflicted";

export type MarketFamily =
  | "match_result"
  | "half_time_full_time"
  | "half_result_and_btts"
  | "both_teams_to_score"
  | "goals"
  | "half_goals"
  | "other_score"
  | "corners"
  | "cards"
  | "offsides"
  | "shots"
  | "throw_ins"
  | "player";

export interface RuleEvidence {
  bookmaker: Bookmaker;
  sourceUrl: string;
  checkedAt: string;
  sourceVersion?: string;
  notes?: string;
}

export interface CanonicalSelection {
  id: string;
  labelTr: string;
  /** Formal condition is deliberately absent until verified against the bookmaker's rules. */
  verification: VerificationStatus;
  evidence: RuleEvidence[];
}

export interface CanonicalMarket {
  id: string;
  family: MarketFamily;
  labelTr: string;
  selections: CanonicalSelection[];
  verification: VerificationStatus;
}

export interface SourceMarketLabel {
  bookmaker: Bookmaker;
  rawMarketName: string;
  rawSelectionName: string;
  marketId: string;
  selectionId: string;
  verification: VerificationStatus;
  evidence: RuleEvidence[];
}

export interface MarketMappingResult {
  status: "matched" | "unknown" | "conflicted";
  marketId?: string;
  selectionId?: string;
  reason?: string;
}
