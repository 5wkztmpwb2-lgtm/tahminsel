import type { BsdArchivedEventRecord } from "./bsd-archive-record.js";
import { BSD_STAT_MAPPINGS } from "./stat-provider-catalog.js";
import type { ExpertDataObservation, ObservationPeriod } from "../engines/bot-contracts.js";
type TeamSide = "home" | "away";
type JsonObject = Record<string, unknown>;
function object(value: unknown): JsonObject | null {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : null;
}
function positiveId(value: unknown): string | null {
  const id = typeof value === "number" ? value : typeof value === "string" && /^\d+$/.test(value) ? Number(value) : NaN;
  return Number.isSafeInteger(id) && id > 0 ? String(id) : null;
}
function teamId(event: JsonObject, side: TeamSide): string | null {
  const nested = object(event[side]) ?? object(event[side === "home" ? "home_team" : "away_team"]);
  return positiveId(event[side === "home" ? "home_team_id" : "away_team_id"]) ?? positiveId(nested?.id);
}
function readCount(root: unknown, path: string): number | null {
  let current: unknown = root;
  for (const part of path.split(".")) { const row = object(current); if (!row || !Object.prototype.hasOwnProperty.call(row, part)) return null; current = row[part]; }
  return typeof current === "number" && Number.isSafeInteger(current) && current >= 0 ? current : null;
}
function hasVerifiedFinalScore(event: JsonObject): boolean {
  const home = event.home_score, away = event.away_score;
  return typeof home === "number" && Number.isSafeInteger(home) && home >= 0 &&
    typeof away === "number" && Number.isSafeInteger(away) && away >= 0;
}
function matchDate(event: JsonObject): string | null {
  for (const key of ["event_date", "kickoff_at", "start_at", "start_time", "start_datetime", "date_time", "date", "scheduled_at"]) {
    const value = event[key]; if (typeof value === "string" && Number.isFinite(Date.parse(value))) return new Date(value).toISOString();
  }
  return null;
}
/** BSD data remains secondary. Missing, failed, unavailable or unconfirmed sections are never interpreted as zero. */
export function mapBsdArchiveRecordToObservations(record: BsdArchivedEventRecord): ExpertDataObservation[] {
  if (!record || typeof record !== "object" || Array.isArray(record) ||
      record.sourceId !== "bsd" || record.matchStatus !== "finished" ||
      record.coverage?.sourceId !== "bsd" || record.coverage?.eventId !== record.sourceEventId ||
      record.coverage?.matchStatus !== "finished" ||
      !Array.isArray(record.presentSections) || !record.presentSections.every(item => typeof item === "string") ||
      !record.presentSections.includes("event") ||
      (record.presentSections.includes("stats") && record.sectionFetchStatus?.stats?.state !== "fetched")) return [];
  const sections = object(record.sections);
  if (!sections) return [];
  const event = object(sections.event), stats = object(sections.stats);
  if (!event || positiveId(event.id) !== positiveId(record.sourceEventId)) return [];
  if (record.presentSections.includes("stats") && !stats) return [];
  if (stats && stats.event_id !== undefined && stats.event_id !== null &&
      positiveId(stats.event_id) !== positiveId(record.sourceEventId)) return [];
  const statsRoot = stats ? object(stats.stats) ?? stats : null;
  const homeId = teamId(event, "home"), awayId = teamId(event, "away"), observedAt = matchDate(event);
  if (!homeId || !awayId || homeId === awayId || !observedAt || !hasVerifiedFinalScore(event)) return [];
  const output: ExpertDataObservation[] = [];
  const addGoalObservation = (
    subjectId: string,
    side: TeamSide,
    metric: "team_goals_scored" | "team_goals_conceded",
    value: number,
    period: ObservationPeriod,
  ) => {
    const definitionId = metric === "team_goals_scored" ? "team-goals-scored-v1" : "team-goals-conceded-v1";
    const key = `bsd:event:${record.sourceEventId}:${metric}:${period}:${side}`;
    output.push({
      observationId: key, matchId: `bsd:event:${record.sourceEventId}`,
      subjectId, teamSide: side, metricDefinitionId: definitionId, metric,
      value, unit: "goals", period, authority: "secondary", completeness: "complete",
      sourceId: "bsd-archive", evidenceId: key, observedAt,
    });
  };
  const fullHome = event.home_score as number, fullAway = event.away_score as number;
  const goalPeriods: Array<{ period: ObservationPeriod; home: number; away: number }> = [
    { period: "full_time", home: fullHome, away: fullAway },
  ];
  const halfHome = event.home_score_ht, halfAway = event.away_score_ht;
  if (Number.isSafeInteger(halfHome) && Number(halfHome) >= 0 &&
      Number.isSafeInteger(halfAway) && Number(halfAway) >= 0 &&
      Number(halfHome) <= fullHome && Number(halfAway) <= fullAway) {
    goalPeriods.unshift({ period: "first_half", home: Number(halfHome), away: Number(halfAway) });
    goalPeriods.splice(1, 0, {
      period: "second_half", home: fullHome - Number(halfHome), away: fullAway - Number(halfAway),
    });
  }
  for (const score of goalPeriods) {
    addGoalObservation(homeId, "home", "team_goals_scored", score.home, score.period);
    addGoalObservation(homeId, "home", "team_goals_conceded", score.away, score.period);
    addGoalObservation(awayId, "away", "team_goals_scored", score.away, score.period);
    addGoalObservation(awayId, "away", "team_goals_conceded", score.home, score.period);
  }
  const playerStats = object(sections.playerStats);
  if (record.presentSections.includes("playerStats") &&
      record.sectionFetchStatus?.playerStats?.state === "fetched" &&
      playerStats && positiveId(playerStats.event_id) === positiveId(record.sourceEventId) &&
      Array.isArray(playerStats.player_stats)) {
    const playerRows = playerStats.player_stats.map(object).filter((row): row is JsonObject => row !== null);
    const playerIdCounts = new Map<string, number>();
    for (const row of playerRows) {
      const id = positiveId(row.player_id);
      if (id) playerIdCounts.set(id, (playerIdCounts.get(id) ?? 0) + 1);
    }
    const playerMetrics = [
      { metric: "player_goals", field: "goals", unit: "goals" },
      { metric: "player_assists", field: "goal_assist", unit: "assists" },
      { metric: "player_shots", field: "total_shots", unit: "shots" },
      { metric: "player_shots_on_target", field: "shots_on_target", unit: "shots" },
      { metric: "goalkeeper_saves", field: "saves", unit: "saves" },
      { metric: "player_passes", field: "total_pass", unit: "passes" },
      { metric: "player_passes_completed", field: "accurate_pass", unit: "passes" },
      { metric: "player_tackles", field: "total_tackle", unit: "tackles" },
      { metric: "player_fouls_committed", field: "fouls", unit: "fouls" },
      { metric: "player_fouls_won", field: "was_fouled", unit: "fouls" },
      { metric: "player_offsides", field: "total_offside", unit: "offsides" },
    ] as const;
    for (const row of playerRows) {
      const playerId = positiveId(row.player_id);
      const playerTeamId = positiveId(row.team_id);
      const minutesPlayed = row.minutes_played;
      const side: TeamSide | null = playerTeamId === homeId ? "home"
        : playerTeamId === awayId ? "away" : null;
      if (!playerId || playerIdCounts.get(playerId) !== 1 || !side ||
          row.event_id !== undefined && positiveId(row.event_id) !== positiveId(record.sourceEventId) ||
          !Number.isSafeInteger(minutesPlayed) || Number(minutesPlayed) <= 0) continue;
      for (const mapping of playerMetrics) {
        const value = readCount(row, mapping.field);
        if (value === null) continue;
        const key = `bsd:event:${record.sourceEventId}:player:${playerId}:${mapping.metric}`;
        output.push({
          observationId: key, matchId: `bsd:event:${record.sourceEventId}`,
          subjectId: playerId, teamSide: side,
          metricDefinitionId: `bsd-${mapping.metric}-v1`, metric: mapping.metric,
          value, unit: mapping.unit, period: "full_time",
          authority: "secondary", completeness: "complete",
          sourceId: "bsd-archive", evidenceId: key, observedAt,
        });
      }
    }
  }
  if (!statsRoot) return output;
  const metrics = BSD_STAT_MAPPINGS.filter(mapping =>
    ["corners", "shots", "shots_on_target", "fouls", "offsides", "yellow_cards", "red_cards", "goal_kicks", "woodwork"].includes(mapping.metric));
  for (const mapping of metrics) {
    const paths = mapping.fields;
    const periods: Array<{ period: ObservationPeriod; fields: readonly string[] }> = [
      { period: "first_half", fields: typeof paths.firstHalf === "string" ? [paths.firstHalf] : paths.firstHalf },
      { period: "full_time", fields: typeof paths.fullTime === "string" ? [paths.fullTime] : paths.fullTime },
    ];
    for (const period of periods) {
      const [homePath, awayPath] = period.fields;
      if (!homePath || !awayPath) continue;
      const homeValue = readCount({ stats: statsRoot }, homePath), awayValue = readCount({ stats: statsRoot }, awayPath);
      if (homeValue === null || awayValue === null) continue;
      for (const [side, subjectId, value] of [["home", homeId, homeValue], ["away", awayId, awayValue]] as const) {
        const key = `bsd:event:${record.sourceEventId}:${mapping.metric}:${period.period}:${side}`;
        output.push({ observationId: key, matchId: `bsd:event:${record.sourceEventId}`, subjectId, teamSide: side,
          metricDefinitionId: mapping.definitionId, metric: mapping.metric, value, unit: "count", period: period.period,
          authority: "secondary", completeness: "complete", sourceId: "bsd-archive", evidenceId: key, observedAt });
      }
    }
  }
  return output;
}
