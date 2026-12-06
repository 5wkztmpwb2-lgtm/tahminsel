import type { SharedExpertBotInput, ExpertDataObservation } from "../engines/bot-contracts.js";
import { readBsdArchiveObservationPage } from "./bsd-archive-observation-reader.js";
import type { BsdPostgresExecutor } from "./bsd-postgres-archive-persistence.js";

export interface BsdArchiveMatchLoadOptions {
  /** Keep each read bounded; this path is read-only and never starts ingestion. */
  pageSize?: number;
  maxPages?: number;
  checkedAt?: string;
}

export interface BsdArchiveMatchLoadResult {
  input: SharedExpertBotInput;
  scannedRecords: number;
  mappedRecords: number;
  attachedObservations: number;
  nextOffset: number | null;
}

/**
 * Attaches historical BSD observations to the existing, meaning-verified bot
 * input. It reads only the existing archive; it does not call the BSD API,
 * write to Supabase, or promote BSD's secondary authority to official.
 *
 * The current BSD projection contains team match-stat observations. Goal and
 * player evidence are intentionally not fabricated from absent archive fields.
 */
export async function attachBsdArchiveObservations(
  executor: Pick<BsdPostgresExecutor, "query">,
  input: SharedExpertBotInput,
  options: BsdArchiveMatchLoadOptions = {},
): Promise<BsdArchiveMatchLoadResult> {
  const pageSize = options.pageSize ?? 200;
  const maxPages = options.maxPages ?? 5;
  const checkedAt = options.checkedAt ?? new Date().toISOString();
  const kickoffMs = Date.parse(input.match.kickoffAt);
  const checkedAtMs = Date.parse(checkedAt);

  if (!Number.isFinite(kickoffMs)) throw new Error("Target match kickoffAt must be a valid date");
  if (!Number.isFinite(checkedAtMs)) throw new Error("BSD archive checkedAt must be a valid date");
  if (!Number.isSafeInteger(maxPages) || maxPages < 1 || maxPages > 25) {
    throw new Error("BSD archive maxPages must be between 1 and 25");
  }
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 5000) {
    throw new Error("BSD archive pageSize must be between 1 and 5000");
  }

  const observations: ExpertDataObservation[] = [];
  let scannedRecords = 0;
  let mappedRecords = 0;
  let nextOffset: number | null = 0;

  for (let page = 0; page < maxPages && nextOffset !== null; page += 1) {
    const result = await readBsdArchiveObservationPage(executor, {
      limit: pageSize,
      offset: nextOffset,
    });
    scannedRecords += result.scannedRecords;
    mappedRecords += result.mappedRecords;
    nextOffset = result.nextOffset;

    for (const observation of result.observations) {
      const observedAtMs = Date.parse(observation.observedAt);
      const belongsToTargetTeams =
        observation.subjectId === input.match.homeTeamId ||
        observation.subjectId === input.match.awayTeamId;
      if (!belongsToTargetTeams || observation.matchId === input.match.matchId ||
          !Number.isFinite(observedAtMs) || observedAtMs >= kickoffMs ||
          observedAtMs > checkedAtMs) continue;
      observations.push(observation);
    }
  }

  const existingIds = new Set(input.observations.map(item => item.observationId));
  const attached = observations.filter(item => !existingIds.has(item.observationId));
  const existingSourceIds = new Set(input.sources.map(source => source.sourceId));
  const sources = existingSourceIds.has("bsd-archive")
    ? input.sources
    : [...input.sources, {
        sourceId: "bsd-archive" as const,
        status: "available" as const,
        checkedAt: new Date(checkedAt).toISOString(),
      }];

  return {
    input: {
      ...input,
      observations: [...input.observations, ...attached],
      sources,
    },
    scannedRecords,
    mappedRecords,
    attachedObservations: attached.length,
    nextOffset,
  };
}
