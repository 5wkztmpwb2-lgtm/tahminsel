import type { StatProviderMapping } from "./stat-provider-adapter.js";

/**
 * Field paths verified against BSD's published Football API v2 OpenAPI schema.
 * Runtime payloads still fail closed when any field is null, missing, or malformed.
 */
const bsdEvidence = {
  sourceUrl: "https://sports.bzzoiro.com/api/schema/?format=json",
  checkedAt: "2026-12-04T00:00:00Z",
  schemaVersion: "BSD OpenAPI 3.0.3 / Bzzoiro Sports Data API 1.0.0 / EventStatsV2Schema",
  notes: "OpenAPI defines _StatsByPeriodV2Schema.first_half as home/away _SideStatsV2Schema objects; _SideStatsV2Schema explicitly declares corner_kicks, total_shots and shots_on_target as nullable integers. Runtime null/missing values remain blocked."
} as const;

export const BSD_STAT_MAPPING_CANDIDATES: readonly StatProviderMapping[] = [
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
export function getBsdStatStatMapping(metric: StatProviderMapping["metric"]): StatProviderMapping | undefined {
  return BSD_STAT_MAPPING_CANDIDATES.find(mapping => mapping.metric === metric);
}
