import type { ExpertDataObservation } from "../engines/bot-contracts.js";
import {
  mapImportedArchiveToObservations,
  type ImportedArchiveMatch,
  type ImportedArchiveObservationResult,
} from "./imported-archive-observation-adapter.js";

/**
 * Maçkolik public-page observations entered after a human has reviewed the
 * visible page. This is deliberately NOT a scraper or HTTP client.
 *
 * Every observation remains secondary and is therefore not production-bot
 * eligible under the current official-evidence gate. The source page URL is
 * retained in evidenceId so Data Pool records can be audited back to the page.
 */
export interface MackolikReviewedPageMatch extends Omit<ImportedArchiveMatch, "sourceId"> {
  sourcePageUrl: string;
  reviewedAt: string;
}

export interface MackolikReviewedPageResult extends ImportedArchiveObservationResult {
  observations: ExpertDataObservation[];
}

function isMackolikPublicPageUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      !url.username && !url.password &&
      (url.hostname === "mackolik.com" || url.hostname.endsWith(".mackolik.com"));
  } catch {
    return false;
  }
}

/**
 * Converts manually reviewed, publicly viewable Maçkolik match-page facts into
 * the existing archive observation contract. It does not fetch pages, discover
 * endpoints, bypass access controls, or infer absent statistics.
 */
export function mapMackolikReviewedPagesToObservations(
  records: readonly MackolikReviewedPageMatch[],
): MackolikReviewedPageResult {
  if (!Array.isArray(records)) {
    return {
      observations: [],
      acceptedRecords: 0,
      rejectedRecords: [{ reason: "mackolik_review_input_must_be_an_array" }],
    };
  }

  const validRecords: ImportedArchiveMatch[] = [];
  const rejectedRecords: MackolikReviewedPageResult["rejectedRecords"] = [];
  const evidenceUrls = new Set<string>();
  const sourceEvidenceByArchiveMatchId = new Map<string, { sourcePageUrl: string; reviewedAt: string }>();

  for (const record of records) {
    const sourceEventId = typeof record?.sourceEventId === "string" ? record.sourceEventId.trim() : "";
    const matchId = typeof record?.matchId === "string" ? record.matchId.trim() : "";

    if (!isMackolikPublicPageUrl(record?.sourcePageUrl) ||
        typeof record?.reviewedAt !== "string" ||
        !Number.isFinite(Date.parse(record.reviewedAt)) ||
        !sourceEventId || !matchId) {
      rejectedRecords.push({
        ...(sourceEventId ? { sourceEventId } : {}),
        reason: "mackolik_source_url_timestamp_or_identity_invalid",
      });
      continue;
    }

    const evidenceKey = `${sourceEventId}::${matchId}`;
    if (evidenceUrls.has(evidenceKey)) {
      rejectedRecords.push({
        sourceEventId,
        reason: "duplicate_mackolik_reviewed_page_match",
      });
      continue;
    }

    evidenceUrls.add(evidenceKey);
    const { sourcePageUrl: _sourcePageUrl, reviewedAt: _reviewedAt, ...match } = record;
    const sourceId = "mackolik-public-page-manual-review";
    const sourceEventIdKind = record.sourceEventIdKind ?? "derived";
    const archiveMatchId = `archive:${sourceId}::${sourceEventIdKind}::${sourceEventId}:${matchId}`;
    validRecords.push({
      ...match,
      sourceEventId,
      sourceEventIdKind,
      matchId,
      sourceId,
    });
    sourceEvidenceByArchiveMatchId.set(
      archiveMatchId,
      { sourcePageUrl: record.sourcePageUrl, reviewedAt: new Date(record.reviewedAt).toISOString() },
    );
  }

  const mapped = mapImportedArchiveToObservations(validRecords);
  const observations = mapped.observations.map((observation) => {
    const evidence = sourceEvidenceByArchiveMatchId.get(observation.matchId);
    return {
      ...observation,
      evidenceId: evidence
        ? `${evidence.sourcePageUrl}#reviewedAt=${encodeURIComponent(evidence.reviewedAt)}&evidence=${encodeURIComponent(observation.evidenceId)}`
        : observation.evidenceId,
    };
  });

  return {
    observations,
    acceptedRecords: mapped.acceptedRecords,
    rejectedRecords: [...rejectedRecords, ...mapped.rejectedRecords],
  };
}
