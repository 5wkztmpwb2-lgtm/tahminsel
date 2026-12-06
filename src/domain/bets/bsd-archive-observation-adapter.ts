import type { BsdArchivedEventRecord } from "./bsd-archive-record.js";
import { BSD_STAT_MAPPINGS } from "./stat-provider-catalog.js";
import type { ExpertDataObservation, ObservationPeriod } from "../engines/bot-contracts.js";

type TeamSide = "home" | "away";
type JsonObject = Record<string, unknown>;

function object(value: unknown): JsonObject | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as JsonObject : null;
}

function positiveId(value: unknown): string | null {
  const id = typeof value === "number" ? value : typeof value === "string" && /^\d+$/.test(value) ? Number(value) : NaN;
  return Number.isSafeInteger(id) && id > 0 ? String(id) : null;
}

function teamId(event: JsonObject, side: TeamSide): string | null {
  const nested = object(event[side]) ?? object(event[side === "home" ? "home_team" : "away_team"]);
  return positiveId(event[side === "home" ? "home_team_id" : "away_team_id"]) ??
    positiveId(nested?.id);
}

function readCount(root: unknown, path: string): number | null {
  let current: unknown = root;
  for (const part of path.split(".")) {
    const row = object(current);
    if (!row || !Object.prototype.hasOwnProperty.call(row, part)) return null;
    current = row[part];
  }
  return typeof current === "number" && Number.isSafeInteger(current) && current >= 0
    ? current : null;
}

function matchDate(event: JsonObject): string | null {
  for (const key of ["event_date", "kickoff_at", "start_at", "start_time", "start_datetime", "date_time", "date", "scheduled_at"]) {
    const value = event[key];
    if (typeof value === "string" && Number.isFinite(Date.parse(value))) {
      return new Date(value).toISOString();
    }
  }
  return null;
}

/**
 * Converts a finished BSD archive envelope into provenance-preserving team observations.
 * BSD remains explicitly secondary; null/missing counters are never converted to zero.
 * Records without stable team IDs or a valid match date are rejected in full.
 */
export function mapBsdArchiveRecordToObservations(
  record: BsdArchivedEventRecord,
): ExpertDataObservation[] {
  if (record.sourceId !== "bsd" || record.matchStatus !== "finished" ||
      record.coverage.sourceId !== "bsd" || record.coverage.eventId !== record.sourceEventId ||
      !record.presentSections.includes("stats") ||
      record.sectionFetchStatus.stats?.state === "failed" ||
      record.sectionFetchStatus.stats?.state === "unavailable") return [];

  const event = object(record.sections.event);
  const stats = object(record.sections.stats);
  if (!event || !stats) return [];
  // BSD responses may wrap the counters in a second `stats` property.
  // Normalize both archived envelope shapes without guessing missing values.
  const statsRoot = object(stats.stats) ?? stats;
  const homeId = teamId(event, "home");
  const awayId = teamId(event, "away");
  const observedAt = matchDate(event);
  if (!homeId || !awayId || homeId === awayId || !observedAt) return [];

  const output: ExpertDataObservation[] = [];
  const metrics = BSD_STAT_MAPPINGS.filter(mapping =>
    ["corners", "shots", "shots_on_target", "fouls", "offsides", "yellow_cards", "red_cards"].includes(mapping.metric)
  );

  for (const mapping of metrics) {
    const paths = mapping.fields;
    const periodPaths: Array<{ period: ObservationPeriod; root: string; fields: readonly string[] }> = [
      { period: "first_half", root: "stats.first_half", fields: typeof paths.firstHalf === "string" ? [paths.firstHalf] : paths.firstHalf },
      { period: "full_time", root: "stats", fields: typeof paths.fullTime === "string" ? [paths.fullTime] : paths.fullTime },
    ];
    for (const period of periodPaths) {
      const [homePath, awayPath] = period.fields;
      if (!homePath || !awayPath) continue;
      const homeValue = readCount({ stats: statsRoot }, homePath);
      const awayValue = readCount({ stats: statsRoot }, awayPath);
      if (homeValue === null || awayValue === null) continue;
      for (const [side, subjectId, value] of [
        ["home", homeId, homeValue], ["away", awayId, awayValue],
      ] as const) {
        const key = `bsd:event:${record.sourceEventId}:${mapping.metric}:${period.period}:${side}`;
        output.push({
          observationId: key,
          matchId: `bsd:event:${record.sourceEventId}`,
          subjectId,
          teamSide: side,
          metricDefinitionId: mapping.definitionId,
          metric: mapping.metric,
          value,
          unit: "count",
          period: period.period,
          authority: "secondary",
          completeness: "complete",
          sourceId: "bsd-archive",
          evidenceId: key,
          observedAt,
        });
      }
    }
  }
  return output;
}
