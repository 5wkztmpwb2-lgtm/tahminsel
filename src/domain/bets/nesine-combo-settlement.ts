import type { ComboCondition, ComboMetric } from "./types.js";

export interface ComboConditionEvidence {
  sourceId: string;
  matchId: string;
  authority: "official" | "secondary";
  completeness: "complete" | "incomplete";
  fetchedAt: string;
  metric: ComboMetric;
  scope: "match" | "team";
  teamSide?: "home" | "away";
  definitionId: string;
  unit: "count";
  value: number;
  evidence: {
    sourceUrl: string;
    checkedAt: string;
    sourceVersion: string;
    notes: string;
  };
}

export type ComboSettlementResult =
  | { status: "settled"; outcome: "win" | "loss"; conditionOutcomes: Array<{ sourceLabel: string; outcome: "win" | "loss"; observedValue: number }>; sourceIds: string[] }
  | { status: "blocked"; cause: "unknown" | "conflicted" | "invalid"; reason: string; sourceIds?: string[] };

function normalizeTeamName(value: string): string {
  return value.trim().toLocaleLowerCase("tr-TR").replace(/\s+/g, " ");
}

function validMetric(value: unknown): value is ComboMetric {
  return ["goals", "corners", "cards", "shots", "shots_on_target", "goal_kicks", "throw_ins", "fouls"].includes(String(value));
}

function validEvidence(feed: ComboConditionEvidence): boolean {
  const proof = feed.evidence;
  if (!proof || typeof proof.sourceUrl !== "string" || !proof.sourceUrl.startsWith("https://") ||
      !Number.isFinite(Date.parse(proof.checkedAt)) ||
      typeof proof.sourceVersion !== "string" || !proof.sourceVersion.trim() ||
      typeof proof.notes !== "string" || !proof.notes.trim()) return false;
  try {
    const url = new URL(proof.sourceUrl);
    return url.protocol === "https:" && !!url.hostname;
  } catch {
    return false;
  }
}

function validFeed(feed: ComboConditionEvidence): boolean {
  return !!feed &&
    typeof feed.sourceId === "string" && !!feed.sourceId.trim() &&
    typeof feed.matchId === "string" && !!feed.matchId.trim() &&
    (feed.authority === "official" || feed.authority === "secondary") &&
    (feed.completeness === "complete" || feed.completeness === "incomplete") &&
    Number.isFinite(Date.parse(feed.fetchedAt)) &&
    validMetric(feed.metric) &&
    (feed.scope === "match" || feed.scope === "team") &&
    (feed.scope === "match" ? feed.teamSide === undefined : feed.teamSide === "home" || feed.teamSide === "away") &&
    typeof feed.definitionId === "string" && !!feed.definitionId.trim() &&
    feed.unit === "count" && Number.isSafeInteger(feed.value) && feed.value >= 0 &&
    validEvidence(feed);
}

/** Evaluates each combo leg only against complete, official, definition-specific evidence. */
export function settleNesineComboConditions(
  expectedMatchId: string,
  homeTeamName: string,
  awayTeamName: string,
  conditions: readonly ComboCondition[],
  feeds: readonly ComboConditionEvidence[],
): ComboSettlementResult {
  if (typeof expectedMatchId !== "string" || !expectedMatchId.trim() ||
      typeof homeTeamName !== "string" || !homeTeamName.trim() ||
      typeof awayTeamName !== "string" || !awayTeamName.trim() ||
      normalizeTeamName(homeTeamName) === normalizeTeamName(awayTeamName)) {
    return { status: "blocked", cause: "invalid", reason: "Combo match and distinct team identities are required" };
  }
  if (!Array.isArray(conditions) || conditions.length < 2 || conditions.length > 3 ||
      !Array.isArray(feeds)) {
    return { status: "blocked", cause: "invalid", reason: "Nesine combo requires two or three conditions and an evidence array" };
  }

  const feedKeys = new Set<string>();
  for (const feed of feeds) {
    if (!validFeed(feed)) return { status: "blocked", cause: "invalid", reason: "Malformed combo metric evidence" };
    if (feed.matchId !== expectedMatchId)
      return { status: "blocked", cause: "invalid", reason: "Combo evidence belongs to a different match" };
    const key = [feed.sourceId, feed.metric, feed.scope, feed.teamSide ?? "match"].join(":");
    if (feedKeys.has(key)) return { status: "blocked", cause: "invalid", reason: "Duplicate combo metric evidence supplied" };
    feedKeys.add(key);
  }

  const conditionOutcomes: Array<{ sourceLabel: string; outcome: "win" | "loss"; observedValue: number }> = [];
  const sourceIds = new Set<string>();
  let blocked: Extract<ComboSettlementResult, { status: "blocked" }> | undefined;
  const recordBlocked = (next: Extract<ComboSettlementResult, { status: "blocked" }>) => {
    const priority = { unknown: 1, conflicted: 2, invalid: 3 } as const;
    if (!blocked || priority[next.cause] > priority[blocked.cause]) blocked = next;
  };

  for (const condition of conditions) {
    if (!condition || !validMetric(condition.metric) ||
        (condition.scope !== "match" && condition.scope !== "team") ||
        !Number.isSafeInteger(condition.threshold) || condition.threshold < 1 ||
        condition.operator !== "at_least" || typeof condition.sourceLabel !== "string" || !condition.sourceLabel.trim() ||
        (condition.scope === "team" && (typeof condition.teamName !== "string" || !condition.teamName.trim())) ||
        (condition.scope === "match" && condition.teamName !== undefined)) {
      return { status: "blocked", cause: "invalid", reason: "Malformed or unsupported parsed combo condition" };
    }

    let teamSide: "home" | "away" | undefined;
    if (condition.scope === "team") {
      const team = normalizeTeamName(condition.teamName!);
      teamSide = team === normalizeTeamName(homeTeamName) ? "home"
        : team === normalizeTeamName(awayTeamName) ? "away" : undefined;
      if (!teamSide) {
        recordBlocked({ status: "blocked", cause: "unknown", reason: "Combo team prefix does not match either fixture participant" });
        continue;
      }
    }

    const matching = feeds.filter(feed => feed.metric === condition.metric &&
      feed.scope === condition.scope && feed.teamSide === teamSide && feed.completeness === "complete");
    const official = matching.filter(feed => feed.authority === "official");
    if (official.length === 0) {
      recordBlocked({ status: "blocked", cause: "unknown", reason: `No complete official evidence for combo metric: ${condition.metric}` });
      continue;
    }
    const baseline = official[0]!;
    if (matching.some(feed => feed.definitionId !== baseline.definitionId)) {
      recordBlocked({ status: "blocked", cause: "invalid", reason: `Combo metric definitions are not comparable: ${condition.metric}` });
      continue;
    }
    if (matching.some(feed => feed.value !== baseline.value)) {
      recordBlocked({ status: "blocked", cause: "conflicted", reason: `Complete combo metric feeds disagree: ${condition.metric}`,
        sourceIds: matching.map(feed => feed.sourceId) });
      continue;
    }
    for (const feed of official) sourceIds.add(feed.sourceId);
    conditionOutcomes.push({
      sourceLabel: condition.sourceLabel,
      outcome: baseline.value >= condition.threshold ? "win" : "loss",
      observedValue: baseline.value,
    });
  }

  if (conditionOutcomes.some(item => item.outcome === "loss")) {
    return { status: "settled", outcome: "loss", conditionOutcomes, sourceIds: [...sourceIds] };
  }
  if (blocked) {
    const combinedSourceIds = [...new Set([...(blocked.sourceIds ?? []), ...sourceIds])];
    return { ...blocked, ...(combinedSourceIds.length ? { sourceIds: combinedSourceIds } : {}) };
  }
  if (conditionOutcomes.length !== conditions.length)
    return { status: "blocked", cause: "unknown", reason: "Combo condition evidence is incomplete" };
  return { status: "settled", outcome: "win", conditionOutcomes, sourceIds: [...sourceIds] };
}
