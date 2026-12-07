import { createHash } from "node:crypto";
import type { Bookmaker } from "./types.js";
import { BettingMappingRegistry } from "./mapping-registry.js";
import {
  captureBookmakerSnapshot,
  type BookmakerSnapshotCapture,
  type RawBookmakerMarket
} from "./bookmaker-feed-capture.js";

export interface RawBookmakerResponseInput {
  bookmaker: Bookmaker;
  sourceEventId: string;
  fetchedAt: string;
  payloadVersion: string;
  /** Sanitized HTTPS endpoint; credentials, query strings and fragments are rejected downstream. */
  sourceUrl: string;
  /** Exact response bytes, before JSON decoding or text normalization. */
  responseBody: Uint8Array;
  /** Provider-specific parser. It must preserve the raw market and selection labels. */
  parseMarkets: (responseBody: Uint8Array) => readonly RawBookmakerMarket[];
}

/**
 * Provider-neutral ingestion boundary.
 *
 * This generic adapter deliberately classifies every parsed label as
 * aggregator_normalized. A caller cannot promote labels to operator_native
 * merely by setting a flag. A future operator-specific adapter must establish
 * provenance from a documented source contract before it can use the lower
 * level capture boundary.
 */
export function captureRawBookmakerResponse(
  input: RawBookmakerResponseInput,
  registry: BettingMappingRegistry
): BookmakerSnapshotCapture {
  if (!(input.responseBody instanceof Uint8Array) || input.responseBody.byteLength === 0) {
    return { status: "invalid_snapshot", reason: "Raw response body must contain bytes", accepted: [], quarantined: [] };
  }

  const exactBytes = Uint8Array.from(input.responseBody);
  const payloadHash = createHash("sha256").update(exactBytes).digest("hex");

  let markets: readonly RawBookmakerMarket[];
  try {
    markets = input.parseMarkets(Uint8Array.from(exactBytes));
  } catch {
    return { status: "invalid_snapshot", reason: "Provider response parser failed", accepted: [], quarantined: [] };
  }

  return captureBookmakerSnapshot({
    bookmaker: input.bookmaker,
    labelProvenance: "aggregator_normalized",
    sourceEventId: input.sourceEventId,
    fetchedAt: input.fetchedAt,
    payloadVersion: input.payloadVersion,
    sourceUrl: input.sourceUrl,
    payloadHash,
    markets
  }, registry);
}
