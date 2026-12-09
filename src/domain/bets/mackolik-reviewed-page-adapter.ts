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
  const evidenceUrls = new Map<string, string>();
  const sourceEvidenceByArchiveMatchId = new Map<string, { sourcePageUrl: string; reviewedAt: string }>();

  for (const record of records) {
    if (!isMackolikPublicPageUrl(record?.sourcePageUrl) ||
        typeof record?.reviewedAt !== "string" ||
        !Number.isFinite(Date.parse(record.reviewedAt))) {
      rejectedRecords.push({
        ...(typeof record?.sourceEventId === "string" ? { sourceEventId: record.sourceEventId } : {}),
        reason: "mackolik_source_url_or_review_timestamp_invalid",
      });
      continue;
    }

    const sourceEventKey = String(record.sourceEventId ?? "").trim();
    if (!sourceEventKey) {
      rejectedRecords.push({ reason: "mackolik_source_event_id_missing" });
      continue;
    }

    const evidenceKey = `${sourceEventKey}::${record.matchId}`;
    if (evidenceUrls.has(evidenceKey)) {
      rejectedRecords.push({
        sourceEventId: sourceEventKey,
        reason: "duplicate_mackolik_reviewed_page_match",
      });
      continue;
    }

    evidenceUrls.set(evidenceKey, record.sourcePageUrl);
    const { sourcePageUrl: _sourcePageUrl, reviewedAt: _reviewedAt, ...match } = record;
    const sourceId = "mackolik-public-page-manual-review";
    validRecords.push({
      ...match,
      sourceId,
    });
    sourceEvidenceByArchiveMatchId.set(
      `archive:${sourceId}::${record.sourceEventId.trim()}:${record.matchId.trim()}`,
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
