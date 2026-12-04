import type { StatProviderMapping } from "./stat-provider-adapter.js";

/**
 * Candidate field paths extracted from BSD's public Football API v2 documentation.
 * These are deliberately UNVERIFIED until an authenticated raw response confirms the
 * exact per-half object shape for each metric. They must not enter settlement.
 */
const bsdEvidence = {
  sourceUrl: "https://sports.bzzoiro.com/docs/football/events/",
  checkedAt: "2026-12-04T00:00:00Z",
  schemaVersion: "BSD Football API v2 docs checked 2026-12-04",
  notes: "Docs name full-time stat keys and show first_half.home/away objects, but do not enumerate the exact per-half keys in the published example. Verify against a real raw /events/{id}/stats/ response before enabling."
} as const;

export const BSD_STAT_MAPPING_CANDIDATES: readonly StatProviderMapping[] = [
  {
    providerId: "sports_bzzoiro",
    metric: "corners",
    definitionId: "bsd-corner-kicks-count-v2-candidate",
    authority: "secondary",
    verification: "unverified",
    fields: {
      firstHalf: ["stats.first_half.home.corner_kicks", "stats.first_half.away.corner_kicks"],
      fullTime: ["stats.home.corner_kicks", "stats.away.corner_kicks"]
    },
    evidence: bsdEvidence
  },
  {
    providerId: "sports_bzzoiro",
    metric: "shots",
    definitionId: "bsd-total-shots-count-v2-candidate",
    authority: "secondary",
    verification: "unverified",
    fields: {
      firstHalf: ["stats.first_half.home.total_shots", "stats.first_half.away.total_shots"],
      fullTime: ["stats.home.total_shots", "stats.away.total_shots"]
    },
    evidence: bsdEvidence
  },
  {
    providerId: "sports_bzzoiro",
    metric: "shots_on_target",
    definitionId: "bsd-shots-on-target-count-v2-candidate",
    authority: "secondary",
    verification: "unverified",
    fields: {
      firstHalf: ["stats.first_half.home.shots_on_target", "stats.first_half.away.shots_on_target"],
      fullTime: ["stats.home.shots_on_target", "stats.away.shots_on_target"]
    },
    evidence: bsdEvidence
  }
];

/** Returns the candidate only; callers cannot mistake it for a verified production mapping. */
export function getBsdStatMappingCandidate(metric: StatProviderMapping["metric"]): StatProviderMapping | undefined {
  return BSD_STAT_MAPPING_CANDIDATES.find(mapping => mapping.metric === metric);
}
