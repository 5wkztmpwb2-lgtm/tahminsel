import type { StatProviderMapping } from "./stat-provider-adapter.js";

/**
 * Field paths verified against BSD's published Football API v2 OpenAPI schema.
 * Runtime payloads still fail closed when any field is null, missing, or malformed.
 */
const bsdEvidence = {
  sourceUrl: "https://sports.bzzoiro.com/api/schema/?format=json",
  checkedAt: "2026-12-05T00:00:00Z",
  schemaVersion: "BSD OpenAPI 3.0.3 / Bzzoiro Sports Data API 1.0.0 / EventStatsV2Schema",
  notes: "BSD Football v2 stats documentation and OpenAPI define per-side count fields for corner_kicks, goal_kicks, hit_woodwork, total_shots, shots_on_target, fouls, yellow_cards, red_cards and offsides. Values may be null when unreported; runtime null/missing values remain blocked."
} as const;

export const BSD_STAT_MAPPINGS: readonly StatProviderMapping[] = [
  {
    providerId: "sports_bzzoiro",
    metric: "corners",
    definitionId: "bsd-corner-kicks-count-v2",
    authority: "secondary",
    verification: "verified",
    fields: {
      firstHalf: ["stats.first_half.home.corner_kicks", "stats.first_half.away.corner_kicks"],
      fullTime: ["stats.home.corner_kicks", "stats.away.corner_kicks"]
    },
    evidence: bsdEvidence
  },
  {
    providerId: "sports_bzzoiro",
    metric: "goal_kicks",
    definitionId: "bsd-goal-kicks-count-v2",
    authority: "secondary",
    verification: "verified",
    fields: {
      firstHalf: ["stats.first_half.home.goal_kicks", "stats.first_half.away.goal_kicks"],
      fullTime: ["stats.home.goal_kicks", "stats.away.goal_kicks"]
    },
    evidence: bsdEvidence
  },
  {
    providerId: "sports_bzzoiro",
    metric: "woodwork",
    definitionId: "bsd-hit-woodwork-count-v2",
    authority: "secondary",
    verification: "verified",
    fields: {
      firstHalf: ["stats.first_half.home.hit_woodwork", "stats.first_half.away.hit_woodwork"],
      fullTime: ["stats.home.hit_woodwork", "stats.away.hit_woodwork"]
    },
    evidence: bsdEvidence
  },
  {
    providerId: "sports_bzzoiro",
    metric: "shots",
    definitionId: "bsd-total-shots-count-v2",
    authority: "secondary",
    verification: "verified",
    fields: {
      firstHalf: ["stats.first_half.home.total_shots", "stats.first_half.away.total_shots"],
      fullTime: ["stats.home.total_shots", "stats.away.total_shots"]
    },
    evidence: bsdEvidence
  },
  {
    providerId: "sports_bzzoiro",
    metric: "fouls",
    definitionId: "bsd-fouls-count-v2",
    authority: "secondary",
    verification: "verified",
    fields: {
      firstHalf: ["stats.first_half.home.fouls", "stats.first_half.away.fouls"],
      fullTime: ["stats.home.fouls", "stats.away.fouls"]
    },
    evidence: bsdEvidence
  },
  {
    providerId: "sports_bzzoiro",
    metric: "yellow_cards",
    definitionId: "bsd-yellow-cards-count-v2",
    authority: "secondary",
    verification: "verified",
    fields: {
      firstHalf: ["stats.first_half.home.yellow_cards", "stats.first_half.away.yellow_cards"],
      fullTime: ["stats.home.yellow_cards", "stats.away.yellow_cards"]
    },
    evidence: bsdEvidence
  },
  {
    providerId: "sports_bzzoiro",
    metric: "red_cards",
    definitionId: "bsd-red-cards-count-v2",
    authority: "secondary",
    verification: "verified",
    fields: {
      firstHalf: ["stats.first_half.home.red_cards", "stats.first_half.away.red_cards"],
      fullTime: ["stats.home.red_cards", "stats.away.red_cards"]
    },
    evidence: bsdEvidence
  },
  {
    providerId: "sports_bzzoiro",
    metric: "offsides",
    definitionId: "bsd-offsides-count-v2",
    authority: "secondary",
    verification: "verified",
    fields: {
      firstHalf: ["stats.first_half.home.offsides", "stats.first_half.away.offsides"],
      fullTime: ["stats.home.offsides", "stats.away.offsides"]
    },
    evidence: bsdEvidence
  },
  {
    providerId: "sports_bzzoiro",
    metric: "shots_on_target",
    definitionId: "bsd-shots-on-target-count-v2",
    authority: "secondary",
    verification: "verified",
    fields: {
      firstHalf: ["stats.first_half.home.shots_on_target", "stats.first_half.away.shots_on_target"],
      fullTime: ["stats.home.shots_on_target", "stats.away.shots_on_target"]
    },
    evidence: bsdEvidence
  }
];

/** Returns a schema-verified mapping; runtime payload validation is still mandatory. */
export function getBsdStatMapping(metric: StatProviderMapping["metric"]): StatProviderMapping | undefined {
  return BSD_STAT_MAPPINGS.find(mapping => mapping.metric === metric);
}
