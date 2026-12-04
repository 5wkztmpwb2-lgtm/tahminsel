import type { Bookmaker, MarketMappingResult } from "./types.js";
import { BettingMappingRegistry } from "./mapping-registry.js";

export interface RawBookmakerSelection {
  name: string;
  odds: string | number;
}

export interface RawBookmakerMarket {
  name: string;
  selections: readonly RawBookmakerSelection[];
}

export interface RawBookmakerSnapshot {
  bookmaker: Bookmaker;
  sourceEventId: string;
  fetchedAt: string;
  payloadVersion: string;
  /** Sanitized HTTPS endpoint URL; query strings and credentials are forbidden. */
  sourceUrl: string;
  /** SHA-256 of the exact raw response bytes, computed by the source adapter. */
  payloadHash: string;
  markets: readonly RawBookmakerMarket[];
}

export interface CapturedBookmakerSelection {
  bookmaker: Bookmaker;
  sourceEventId: string;
  fetchedAt: string;
  payloadVersion: string;
  sourceUrl: string;
  payloadHash: string;
  rawMarketName: string;
  rawSelectionName: string;
  rawOdds: string | number;
  oddsDecimal: number;
  marketId: string;
  selectionId: string;
}

export interface QuarantinedBookmakerSelection {
  bookmaker: Bookmaker;
  sourceEventId: string;
  fetchedAt: string;
  payloadVersion: string;
  sourceUrl: string;
  payloadHash: string;
  rawMarketName: string;
  rawSelectionName: string;
  rawOdds: string | number;
  reason: string;
  mappingStatus: MarketMappingResult["status"];
}

export type BookmakerSnapshotCapture =
  | { status: "invalid_snapshot"; reason: string; accepted: []; quarantined: [] }
  | { status: "captured"; accepted: CapturedBookmakerSelection[]; quarantined: QuarantinedBookmakerSelection[] };

const BOOKMAKERS: readonly Bookmaker[] = ["nesine", "iddaa", "bilyoner", "oley", "misli"];

function validText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function validSourceUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash;
  } catch { return false; }
}

function parseDecimalOdds(value: string | number): number | undefined {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  if (typeof value === "string" && !/^\d+(?:\.\d+)?$/.test(value.trim())) return undefined;
  const parsed = typeof value === "number" ? value : Number(value.trim());
  return Number.isFinite(parsed) && parsed > 1 ? parsed : undefined;
}

/**
 * Captures raw bookmaker labels without guessing their meaning.
 * Only exact, verified registry matches are emitted as accepted selections;
 * every unknown/conflicted label is returned in quarantine with its provenance.
 */
export function captureBookmakerSnapshot(
  snapshot: RawBookmakerSnapshot,
  registry: BettingMappingRegistry
): BookmakerSnapshotCapture {
  if (!snapshot || !BOOKMAKERS.includes(snapshot.bookmaker) ||
      !validText(snapshot.sourceEventId) ||
      !validText(snapshot.payloadVersion) ||
      !validSourceUrl(snapshot.sourceUrl) ||
      !/^[a-f0-9]{64}$/i.test(snapshot.payloadHash) ||
      !validText(snapshot.fetchedAt) || !Number.isFinite(Date.parse(snapshot.fetchedAt)) ||
      !Array.isArray(snapshot.markets) || snapshot.markets.length === 0) {
    return { status: "invalid_snapshot", reason: "Snapshot identity, timestamp, version or markets are invalid", accepted: [], quarantined: [] };
  }

  const accepted: CapturedBookmakerSelection[] = [];
  const quarantined: QuarantinedBookmakerSelection[] = [];

  for (const market of snapshot.markets) {
    if (!market || !validText(market.name) || !Array.isArray(market.selections)) {
      return { status: "invalid_snapshot", reason: "A market has no valid name or selections array", accepted: [], quarantined: [] };
    }
    for (const selection of market.selections) {
      if (!selection || !validText(selection.name) ||
          (typeof selection.odds !== "string" && typeof selection.odds !== "number")) {
        return { status: "invalid_snapshot", reason: "A selection has an invalid name or odds value", accepted: [], quarantined: [] };
      }

      const mapping = registry.resolve(snapshot.bookmaker, market.name, selection.name);
      const oddsDecimal = parseDecimalOdds(selection.odds);
      if (mapping.status !== "matched" || !mapping.marketId || !mapping.selectionId || oddsDecimal === undefined) {
        quarantined.push({
          bookmaker: snapshot.bookmaker,
          sourceEventId: snapshot.sourceEventId,
          fetchedAt: snapshot.fetchedAt,
          payloadVersion: snapshot.payloadVersion,
          sourceUrl: snapshot.sourceUrl,
          payloadHash: snapshot.payloadHash,
          rawMarketName: market.name,
          rawSelectionName: selection.name,
          rawOdds: selection.odds,
          reason: oddsDecimal === undefined ? "Odds must be a finite decimal price greater than 1" : mapping.reason ?? "No verified canonical mapping",
          mappingStatus: mapping.status
        });
        continue;
      }

      accepted.push({
        bookmaker: snapshot.bookmaker,
        sourceEventId: snapshot.sourceEventId,
        fetchedAt: snapshot.fetchedAt,
        payloadVersion: snapshot.payloadVersion,
        sourceUrl: snapshot.sourceUrl,
        payloadHash: snapshot.payloadHash,
        rawMarketName: market.name,
        rawSelectionName: selection.name,
        rawOdds: selection.odds,
        oddsDecimal,
        marketId: mapping.marketId,
        selectionId: mapping.selectionId
      });
    }
  }

  return { status: "captured", accepted, quarantined };
}
