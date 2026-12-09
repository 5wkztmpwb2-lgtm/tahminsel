import {
  sourceIdentityKey,
  type ExternalMatchIdentity,
} from "./match-identity-registry.js";
import type { ImportedArchiveMatch } from "./imported-archive-observation-adapter.js";

export interface ExternalArchiveGoalTiming {
  sourceEventId: string;
  minutes: readonly number[];
  firstGoalMinute: number;
}
export interface ExternalArchiveIngestItem {
  identity: ExternalMatchIdentity;
  record: ImportedArchiveMatch;
  goalTiming?: ExternalArchiveGoalTiming;
}
export interface ExternalArchivePairRejection {
  row: number;
  reason: string;
}
export interface ExternalArchivePairResult {
  items: ExternalArchiveIngestItem[];
  rejected: ExternalArchivePairRejection[];
}

/**
 * Pairs an adapter's normalized records with its external identities by exact
 * provider namespace, ID kind and source event ID. It never pairs by row order,
 * team names, score, date or kickoff similarity.
 */
export function pairExternalArchiveRecords(
  records: readonly ImportedArchiveMatch[],
  identities: readonly ExternalMatchIdentity[],
  goalTimingRecords: readonly ExternalArchiveGoalTiming[] = [],
): ExternalArchivePairResult {
  if (!Array.isArray(records) || !Array.isArray(identities) || !Array.isArray(goalTimingRecords)) {
    return { items: [], rejected: [{ row: 0, reason: "invalid_archive_pairing_input" }] };
  }

  const identityByKey = new Map<string, ExternalMatchIdentity>();
  const rejected: ExternalArchivePairRejection[] = [];
  const duplicateIdentityKeys = new Set<string>();
  for (const identity of identities) {
    const key = sourceIdentityKey(identity);
    if (identityByKey.has(key)) {
      duplicateIdentityKeys.add(key);
      identityByKey.delete(key);
      rejected.push({ row: 0, reason: "duplicate_source_identity_key" });
    } else if (!duplicateIdentityKeys.has(key)) {
      identityByKey.set(key, identity);
    }
  }

  const timingByEventId = new Map<string, ExternalArchiveGoalTiming>();
  const duplicateTimingIds = new Set<string>();
  for (const timing of goalTimingRecords) {
    if (timingByEventId.has(timing.sourceEventId)) {
      timingByEventId.delete(timing.sourceEventId);
      duplicateTimingIds.add(timing.sourceEventId);
      rejected.push({ row: 0, reason: "duplicate_goal_timing_source_event_id" });
    } else if (!duplicateTimingIds.has(timing.sourceEventId)) {
      timingByEventId.set(timing.sourceEventId, timing);
    }
  }

  const items: ExternalArchiveIngestItem[] = [];
  const usedIdentityKeys = new Set<string>();
  records.forEach((record, index) => {
    const kind = record.sourceEventIdKind ?? "derived";
    const sourcePrefixMatches = (identity: ExternalMatchIdentity) =>
      record.sourceId === identity.provider ||
      record.sourceId.startsWith(identity.provider + "@") ||
      record.sourceId.startsWith(identity.provider + ":");
    const candidates = identities.filter((identity) =>
      (identity.providerMatchIdKind ?? "derived") === kind &&
      identity.providerMatchId === record.sourceEventId &&
      sourcePrefixMatches(identity) &&
      !duplicateIdentityKeys.has(sourceIdentityKey(identity)),
    );
    if (candidates.length !== 1) {
      rejected.push({
        row: index + 1,
        reason: candidates.length === 0 ? "exact_provider_identity_not_found" : "ambiguous_provider_identity",
      });
      return;
    }
    const identity = candidates[0]!;
    const key = sourceIdentityKey(identity);
    if (usedIdentityKeys.has(key)) {
      rejected.push({ row: index + 1, reason: "duplicate_archive_record_for_source_identity" });
      return;
    }
    usedIdentityKeys.add(key);
    const timing = timingByEventId.get(record.sourceEventId);
    if (timing && (timing.minutes.length === 0 ||
        timing.minutes.some((minute) => !Number.isSafeInteger(minute) || minute < 1 || minute > 130) ||
        !Number.isSafeInteger(timing.firstGoalMinute) || timing.firstGoalMinute !== timing.minutes[0])) {
      rejected.push({ row: index + 1, reason: "invalid_goal_timing_evidence" });
      items.push({ identity, record });
      return;
    }
    items.push({ identity, record, ...(timing ? { goalTiming: timing } : {}) });
  });

  identities.forEach((identity) => {
    const key = sourceIdentityKey(identity);
    if (!duplicateIdentityKeys.has(key) && !usedIdentityKeys.has(key)) {
      rejected.push({ row: 0, reason: "source_identity_without_archive_record" });
    }
  });
  goalTimingRecords.forEach((timing) => {
    if (!records.some((record) => record.sourceEventId === timing.sourceEventId)) {
      rejected.push({ row: 0, reason: "goal_timing_without_archive_record" });
    }
  });
  return { items, rejected };
}

export interface ExternalArchivePostgresExecutor {
  query(sql: string, values?: readonly unknown[]): Promise<unknown>;
  transaction?<T>(work: (transactionExecutor: ExternalArchivePostgresExecutor) => Promise<T>): Promise<T>;
}
interface QueryRows<T> { rows: T[]; }
interface PersistedIdentityRow { identity_uuid: string; identity_status: "unmatched" | "candidate" | "verified" | "quarantined"; }
interface PersistedArchiveRow { archive_record_uuid: string; }

function rowsFrom<T>(result: unknown): T[] {
  if (!result || typeof result !== "object" || !("rows" in result) ||
      !Array.isArray((result as QueryRows<T>).rows)) {
    throw new Error("External archive PostgreSQL executor must return { rows }");
  }
  return (result as QueryRows<T>).rows;
}
function nonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}
function validNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
function validateItem(item: ExternalArchiveIngestItem): void {
  const { identity, record } = item;
  if (!nonEmpty(identity.provider) || !nonEmpty(identity.providerScope) ||
      !nonEmpty(identity.providerMatchId) || !nonEmpty(identity.competitionKey) ||
      !nonEmpty(identity.seasonKey) || !nonEmpty(identity.homeTeamId) ||
      !nonEmpty(identity.awayTeamId) || identity.homeTeamId === identity.awayTeamId) {
    throw new Error("External archive identity is missing exact provider, competition, season or team IDs");
  }
  if (!["provider", "derived"].includes(identity.providerMatchIdKind ?? "derived")) {
    throw new Error("External archive provider match ID kind is invalid");
  }
  if (!["exact", "minute", "date_only", "unknown"].includes(identity.kickoffPrecision) ||
      (["exact", "minute"].includes(identity.kickoffPrecision) &&
       (!identity.kickoffAt || !Number.isFinite(Date.parse(identity.kickoffAt))))) {
    throw new Error("External archive kickoff precision and timestamp are inconsistent");
  }
  if (identity.providerMatchId !== record.sourceEventId ||
      (identity.providerMatchIdKind ?? "derived") !== (record.sourceEventIdKind ?? "derived") ||
      identity.homeTeamId !== record.homeTeamId || identity.awayTeamId !== record.awayTeamId) {
    throw new Error("External archive record and source identity do not match exactly");
  }
  if (!nonEmpty(record.sourceId) || !nonEmpty(record.matchId) ||
      !nonEmpty(record.playedAt) || !Number.isFinite(Date.parse(record.playedAt)) ||
      !validNonNegativeInteger(record.fullTimeScore?.home) ||
      !validNonNegativeInteger(record.fullTimeScore?.away)) {
    throw new Error("External archive record has invalid date, identity or full-time score");
  }
  const halfTime = record.halfTimeScore;
  if (halfTime !== undefined && halfTime !== null &&
      (!validNonNegativeInteger(halfTime.home) || !validNonNegativeInteger(halfTime.away) ||
       halfTime.home > record.fullTimeScore.home || halfTime.away > record.fullTimeScore.away)) {
    throw new Error("External archive record has an inconsistent half-time score");
  }
  if (item.goalTiming && (item.goalTiming.sourceEventId !== record.sourceEventId ||
      item.goalTiming.minutes.length === 0 ||
      item.goalTiming.minutes.some((minute) => !Number.isSafeInteger(minute) || minute < 1 || minute > 130) ||
      item.goalTiming.firstGoalMinute !== item.goalTiming.minutes[0])) {
    throw new Error("External archive goal timing does not match the source event");
  }
}

/**
 * Persists imported records as secondary evidence. The adapter never creates a
 * canonical match UUID or verifies a cross-source link. Provider-ID metadata
 * conflicts quarantine the source identity; archive snapshots remain versioned.
 */
export function createPostgresExternalArchivePersistence(executor: ExternalArchivePostgresExecutor) {
  async function persistWith(target: ExternalArchivePostgresExecutor, items: readonly ExternalArchiveIngestItem[]) {
    let persistedCount = 0;
    let quarantinedCount = 0;
    const identityUuids: string[] = [];
    for (const item of items) {
      validateItem(item);
      const identity = item.identity;
      const idKind = identity.providerMatchIdKind ?? "derived";
      const sourceVersion = identity.sourceVersion?.trim() || "unversioned";
      const evidence = JSON.stringify({ history: [identity.evidence ?? {}] });
      const identityResult = await target.query(
        `INSERT INTO public.tahminsel_source_match_identities (
          provider, provider_scope, provider_match_id, provider_match_id_kind,
          source_version, provider_competition_id, provider_season_id,
          provider_home_team_id, provider_away_team_id,
          competition_key, season_key, home_team_id, away_team_id,
          kickoff_at, kickoff_precision, identity_status, evidence, updated_at
        ) VALUES (
          $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'unmatched',$16::jsonb,NOW()
        )
        ON CONFLICT (lower(provider), lower(provider_scope), provider_match_id_kind, provider_match_id)
        DO UPDATE SET
          identity_status = CASE
            WHEN public.tahminsel_source_match_identities.identity_status = 'quarantined' THEN 'quarantined'
            WHEN (
              (public.tahminsel_source_match_identities.competition_key IS NOT NULL AND EXCLUDED.competition_key IS NOT NULL AND public.tahminsel_source_match_identities.competition_key IS DISTINCT FROM EXCLUDED.competition_key) OR
              (public.tahminsel_source_match_identities.season_key IS NOT NULL AND EXCLUDED.season_key IS NOT NULL AND public.tahminsel_source_match_identities.season_key IS DISTINCT FROM EXCLUDED.season_key) OR
              (public.tahminsel_source_match_identities.home_team_id IS NOT NULL AND EXCLUDED.home_team_id IS NOT NULL AND public.tahminsel_source_match_identities.home_team_id IS DISTINCT FROM EXCLUDED.home_team_id) OR
              (public.tahminsel_source_match_identities.away_team_id IS NOT NULL AND EXCLUDED.away_team_id IS NOT NULL AND public.tahminsel_source_match_identities.away_team_id IS DISTINCT FROM EXCLUDED.away_team_id) OR
              (public.tahminsel_source_match_identities.provider_competition_id IS NOT NULL AND EXCLUDED.provider_competition_id IS NOT NULL AND public.tahminsel_source_match_identities.provider_competition_id IS DISTINCT FROM EXCLUDED.provider_competition_id) OR
              (public.tahminsel_source_match_identities.provider_season_id IS NOT NULL AND EXCLUDED.provider_season_id IS NOT NULL AND public.tahminsel_source_match_identities.provider_season_id IS DISTINCT FROM EXCLUDED.provider_season_id) OR
              (public.tahminsel_source_match_identities.provider_home_team_id IS NOT NULL AND EXCLUDED.provider_home_team_id IS NOT NULL AND public.tahminsel_source_match_identities.provider_home_team_id IS DISTINCT FROM EXCLUDED.provider_home_team_id) OR
              (public.tahminsel_source_match_identities.provider_away_team_id IS NOT NULL AND EXCLUDED.provider_away_team_id IS NOT NULL AND public.tahminsel_source_match_identities.provider_away_team_id IS DISTINCT FROM EXCLUDED.provider_away_team_id) OR
              (public.tahminsel_source_match_identities.kickoff_at IS NOT NULL AND EXCLUDED.kickoff_at IS NOT NULL AND public.tahminsel_source_match_identities.kickoff_at IS DISTINCT FROM EXCLUDED.kickoff_at)
            ) THEN 'quarantined'
            ELSE public.tahminsel_source_match_identities.identity_status
          END,
          competition_key = COALESCE(public.tahminsel_source_match_identities.competition_key, EXCLUDED.competition_key),
          season_key = COALESCE(public.tahminsel_source_match_identities.season_key, EXCLUDED.season_key),
          home_team_id = COALESCE(public.tahminsel_source_match_identities.home_team_id, EXCLUDED.home_team_id),
          away_team_id = COALESCE(public.tahminsel_source_match_identities.away_team_id, EXCLUDED.away_team_id),
          provider_competition_id = COALESCE(public.tahminsel_source_match_identities.provider_competition_id, EXCLUDED.provider_competition_id),
          provider_season_id = COALESCE(public.tahminsel_source_match_identities.provider_season_id, EXCLUDED.provider_season_id),
          provider_home_team_id = COALESCE(public.tahminsel_source_match_identities.provider_home_team_id, EXCLUDED.provider_home_team_id),
          provider_away_team_id = COALESCE(public.tahminsel_source_match_identities.provider_away_team_id, EXCLUDED.provider_away_team_id),
          kickoff_at = COALESCE(public.tahminsel_source_match_identities.kickoff_at, EXCLUDED.kickoff_at),
          kickoff_precision = CASE
            WHEN public.tahminsel_source_match_identities.kickoff_precision = 'exact' THEN 'exact'
            WHEN EXCLUDED.kickoff_precision = 'exact' THEN 'exact'
            WHEN public.tahminsel_source_match_identities.kickoff_precision = 'unknown' THEN EXCLUDED.kickoff_precision
            ELSE public.tahminsel_source_match_identities.kickoff_precision
          END,
          source_version = EXCLUDED.source_version,
          evidence = COALESCE(public.tahminsel_source_match_identities.evidence, '{}'::jsonb) ||
            jsonb_build_object('history',
              COALESCE(public.tahminsel_source_match_identities.evidence->'history', '[]'::jsonb) ||
              COALESCE(EXCLUDED.evidence->'history', '[]'::jsonb)),
          updated_at = NOW()
        RETURNING identity_uuid, identity_status`,
        [
          identity.provider.trim(), identity.providerScope.trim(), identity.providerMatchId.trim(), idKind,
          sourceVersion, identity.providerCompetitionId ?? null, identity.providerSeasonId ?? null,
          identity.providerHomeTeamId ?? null, identity.providerAwayTeamId ?? null,
          identity.competitionKey.trim(), identity.seasonKey.trim(), identity.homeTeamId.trim(), identity.awayTeamId.trim(),
          identity.kickoffAt ? new Date(identity.kickoffAt).toISOString() : null,
          identity.kickoffPrecision, evidence,
        ],
      );
      const identityRow = rowsFrom<PersistedIdentityRow>(identityResult)[0];
      if (!identityRow || !nonEmpty(identityRow.identity_uuid)) {
        throw new Error("External archive identity upsert did not return an identity UUID");
      }
      identityUuids.push(identityRow.identity_uuid);
      if (identityRow.identity_status === "quarantined") quarantinedCount += 1;

      const halfTime = item.record.halfTimeScore;
      const archiveResult = await target.query(
        `INSERT INTO public.tahminsel_external_archive_records (
          identity_uuid, source_version, played_at, home_score, away_score,
          ht_home_score, ht_away_score, statistics, goal_timing, normalized_record, authority, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9::jsonb,$10::jsonb,'secondary',NOW())
        ON CONFLICT (identity_uuid, source_version) DO UPDATE SET
          played_at = EXCLUDED.played_at,
          home_score = EXCLUDED.home_score,
          away_score = EXCLUDED.away_score,
          ht_home_score = EXCLUDED.ht_home_score,
          ht_away_score = EXCLUDED.ht_away_score,
          statistics = EXCLUDED.statistics,
          goal_timing = EXCLUDED.goal_timing,
          normalized_record = EXCLUDED.normalized_record,
          authority = 'secondary',
          updated_at = NOW()
        RETURNING archive_record_uuid`,
        [
          identityRow.identity_uuid, sourceVersion, new Date(item.record.playedAt).toISOString(),
          item.record.fullTimeScore.home, item.record.fullTimeScore.away,
          halfTime && halfTime !== null ? halfTime.home : null,
          halfTime && halfTime !== null ? halfTime.away : null,
          JSON.stringify(item.record.stats ?? {}),
          item.goalTiming ? JSON.stringify({ minutes: item.goalTiming.minutes, firstGoalMinute: item.goalTiming.firstGoalMinute }) : null,
          JSON.stringify(item.record),
        ],
      );
      const archiveRow = rowsFrom<PersistedArchiveRow>(archiveResult)[0];
      if (!archiveRow || !nonEmpty(archiveRow.archive_record_uuid)) {
        throw new Error("External archive record upsert did not return an archive UUID");
      }
      persistedCount += 1;
    }
    return { persistedCount, quarantinedCount, identityUuids };
  }

  return {
    async persist(items: readonly ExternalArchiveIngestItem[]) {
      if (!Array.isArray(items)) throw new Error("External archive items must be an array");
      const seen = new Set<string>();
      for (const item of items) {
        const key = sourceIdentityKey(item.identity);
        if (seen.has(key)) throw new Error("External archive batch contains duplicate source identity keys");
        seen.add(key);
      }
      if (executor.transaction) return executor.transaction((transactionExecutor) => persistWith(transactionExecutor, items));
      return persistWith(executor, items);
    },
  };
}
