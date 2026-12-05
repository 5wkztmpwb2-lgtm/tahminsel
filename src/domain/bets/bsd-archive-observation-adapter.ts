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
  const value = typeof current === "number" ? current
    : typeof current === "string" && /^\\d+$/.test(current.trim()) ? Number(current.trim())
      : NaN;
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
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
 * BSD is Tahminsel's canonical licensed provider; null/missing counters are never converted to zero.
 * Records without stable team IDs or a valid match date are rejected in full.
 */
export function mapBsdArchiveRecordToObservations(
  record: BsdArchivedEventRecord,
): ExpertDataObservation[] {
  if (record.sourceId !== "bsd" || record.matchStatus !== "finished" ||
      record.coverage.sourceId !== "bsd" || record.coverage.eventId !== record.sourceEventId ||
      !record.presentSections.includes("event")) return [];

  const event = object(record.sections.event);
  const stats = object(record.sections.stats);
  if (!event) return [];
  const homeId = teamId(event, "home");
  const awayId = teamId(event, "away");
  const observedAt = matchDate(event);
  if (!homeId || !awayId || homeId === awayId || !observedAt) return [];

  const output: ExpertDataObservation[] = [];

  const fullHome = readCount(event, "home_score");
  const fullAway = readCount(event, "away_score");
  if (fullHome !== null && fullAway !== null) {
    const halfHome = readCount(event, "home_score_ht");
    const halfAway = readCount(event, "away_score_ht");
    const goalPeriods: Array<{
      period: ObservationPeriod;
      homeScored: number;
      homeConceded: number;
      awayScored: number;
      awayConceded: number;
    }> = [{
      period: "full_time",
      homeScored: fullHome,
      homeConceded: fullAway,
      awayScored: fullAway,
      awayConceded: fullHome,
    }];
    if (halfHome !== null && halfAway !== null && halfHome <= fullHome && halfAway <= fullAway) {
      goalPeriods.push({
        period: "first_half",
        homeScored: halfHome,
        homeConceded: halfAway,
        awayScored: halfAway,
        awayConceded: halfHome,
      }, {
        period: "second_half",
        homeScored: fullHome - halfHome,
        homeConceded: fullAway - halfAway,
        awayScored: fullAway - halfAway,
        awayConceded: fullHome - halfHome,
      });
    }
    for (const period of goalPeriods) {
      for (const [side, subjectId, scored, conceded] of [
        ["home", homeId, period.homeScored, period.homeConceded],
        ["away", awayId, period.awayScored, period.awayConceded],
      ] as const) {
        for (const [metric, value] of [
          ["team_goals_scored", scored],
          ["team_goals_conceded", conceded],
        ] as const) {
          const key = `bsd:event:${record.sourceEventId}:${metric}:${period.period}:${side}`;
          output.push({
            observationId: key,
            matchId: `bsd:event:${record.sourceEventId}`,
            subjectId,
            teamSide: side,
            metricDefinitionId: `bsd:event:${metric}:v1`,
            metric,
            value,
            unit: "goals",
            period: period.period,
            authority: "primary_provider",
            completeness: "complete",
            sourceId: "bsd-archive",
            evidenceId: key,
            observedAt,
          });
        }
      }
    }
  }

  if (!stats || record.sectionFetchStatus.stats?.state === "failed" ||
      record.sectionFetchStatus.stats?.state === "unavailable") return output;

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
      const homeValue = readCount(record.sections.stats, homePath);
      const awayValue = readCount(record.sections.stats, awayPath);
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
          authority: mapping.authority,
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
