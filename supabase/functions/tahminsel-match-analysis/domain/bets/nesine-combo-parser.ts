import type { ComboCondition, ComboMetric } from "./types.ts";

export type NesineComboParseResult =
  | { status: "parsed"; conditions: readonly ComboCondition[] }
  | { status: "unknown"; reason: string };

const metricByLabel: Readonly<Record<string, ComboMetric>> = {
  "gol": "goals",
  "korner": "corners",
  "kart": "cards",
  "şut": "shots",
  "isb.şut": "shots_on_target",
  "kale vuruşu": "goal_kicks",
  "taç": "throw_ins",
  "faul": "fouls",
};

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase("tr-TR").replace(/\s+/g, " ");
}

/**
 * Parses the exact conjunction syntax used by Nesine's Karşılaşma Kombo
 * selections. Each component is an integer at-least threshold; no line or
 * Asian handicap is inferred from these integer counts.
 */
export function parseNesineComboSelection(rawSelectionName: string): NesineComboParseResult {
  if (typeof rawSelectionName !== "string" || !rawSelectionName.trim()) {
    return { status: "unknown", reason: "Combo selection label is empty" };
  }
  const parts = rawSelectionName.split(",").map(part => part.trim()).filter(Boolean);
  if (parts.length < 2 || parts.length > 3) {
    return { status: "unknown", reason: "Nesine match combos must contain two or three comma-separated conditions" };
  }
  const conditions: ComboCondition[] = [];
  for (const part of parts) {
    const match = part.match(/^(?:(.+?)\s+)?(\d+)\s*\+\s*(.+)$/);
    if (!match) return { status: "unknown", reason: `Combo component is not an integer at-least condition: ${part}` };
    const teamName = match[1]?.trim();
    const threshold = Number(match[2]);
    const metricLabel = normalize(match[3]!);
    const metric = metricByLabel[metricLabel];
    if (!metric) return { status: "unknown", reason: `Combo metric is not verified: ${match[3]}` };
    if (!Number.isSafeInteger(threshold) || threshold < 1) {
      return { status: "unknown", reason: `Combo threshold is invalid: ${match[2]}` };
    }
    if (teamName && /^(?:toplam|iy|ilk yarı|ikinci yarı)$/i.test(normalize(teamName))) {
      return { status: "unknown", reason: `Combo team prefix is not a team identity: ${teamName}` };
    }
    conditions.push({
      metric,
      scope: teamName ? "team" : "match",
      ...(teamName ? { teamName } : {}),
      threshold,
      operator: "at_least",
      sourceLabel: part,
    });
  }
  return { status: "parsed", conditions };
}
