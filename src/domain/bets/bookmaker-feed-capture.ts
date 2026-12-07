import type { Bookmaker, MarketMappingResult } from "./types.js";
import { BettingMappingRegistry } from "./mapping-registry.js";

export interface RawBookmakerSelection {
  name: string;
  odds: string | number;
  /** Provider-native selection/outcome ID, when supplied. */
  sourceSelectionId?: string;
}

export interface RawBookmakerMarket {
  name: string;
  selections: readonly RawBookmakerSelection[];
  /** Provider-native market ID, when supplied. */
  sourceMarketId?: string;
  /** Provider's market period, e.g. full_time or first_half; never inferred. */
  period?: string;
  /** Provider's market shape, e.g. moneyline, line, yesno or labelled. */
  shape?: string;
  /** Exact line/handicap value, kept separate from the selection label. */
  line?: string | number;
  /** Separate bulletin lines for markets evaluated independently in both halves. */
  firstHalfLine?: string | number;
  secondHalfLine?: string | number;
  /** Exact provider bookmaker key, e.g. Iddaa; not assumed to be a native operator ID. */
  sourceBookmakerKey?: string;
}

export type LabelProvenance = "operator_native" | "aggregator_normalized";

export interface RawBookmakerSnapshot {
  /** Explicit origin of labels; normalized aggregator vocabulary is never operator proof. */
  labelProvenance: LabelProvenance;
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
  labelProvenance: LabelProvenance;
  rawMarketName: string;
  rawSelectionName: string;
  rawOdds: string | number;
  sourceBookmakerKey?: string;
  sourceMarketId?: string;
  sourceSelectionId?: string;
  period?: string;
  shape?: string;
  line?: string | number;
  firstHalfLine?: string | number;
  secondHalfLine?: string | number;
  oddsDecimal: number;
  oddsAvailability: "open";
  marketId: string;
  selectionId: string;
}

export interface QuarantinedBookmakerSelection {
  labelProvenance: LabelProvenance;
  bookmaker: Bookmaker;
  sourceEventId: string;
  fetchedAt: string;
  payloadVersion: string;
  sourceUrl: string;
  payloadHash: string;
  rawMarketName: string;
  rawSelectionName: string;
  rawOdds: string | number;
  /** "-" in the operator bulletin means the selection exists but no price is opened. */
  oddsAvailability: "not_opened" | "invalid";
  /** Operator-unpriced selection signal; not a numeric probability or an open price. */
  oddsSignal?: "operator_unpriced_high_likelihood";
  sourceBookmakerKey?: string;
  sourceMarketId?: string;
  sourceSelectionId?: string;
  period?: string;
  shape?: string;
  line?: string | number;
  firstHalfLine?: string | number;
  secondHalfLine?: string | number;
  reason: string;
  mappingStatus: MarketMappingResult["status"];
}

export type BookmakerSnapshotCapture =
  | { status: "invalid_snapshot"; reason: string; accepted: []; quarantined: [] }
  | { status: "captured"; accepted: CapturedBookmakerSelection[]; quarantined: QuarantinedBookmakerSelection[] };

const BOOKMAKERS: readonly Bookmaker[] = ["nesine", "iddaa", "bilyoner", "oley", "misli"];

function validIsoTimestamp(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,3})?(Z|([+-])(\d{2}):(\d{2}))$/.exec(value);
  if (!match) return false;
  const [, yearText, monthText, dayText, hourText, minuteText, secondText, zone, , offsetHourText, offsetMinuteText] = match;
  const year = Number(yearText), month = Number(monthText), day = Number(dayText);
  const hour = Number(hourText), minute = Number(minuteText), second = Number(secondText);
  if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) return false;
  const calendar = new Date(0);
  calendar.setUTCFullYear(year, month - 1, day);
  calendar.setUTCHours(0, 0, 0, 0);
  if (calendar.getUTCFullYear() !== year || calendar.getUTCMonth() !== month - 1 || calendar.getUTCDate() !== day) return false;
  if (zone !== "Z" && (Number(offsetHourText) > 14 || Number(offsetMinuteText) > 59 ||
      (Number(offsetHourText) === 14 && Number(offsetMinuteText) !== 0))) return false;
  return Number.isFinite(Date.parse(value));
}

function validText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function validOptionalLine(value: unknown): boolean {
  return value === undefined ||
    (typeof value === "string" && value.trim().length > 0) ||
    (typeof value === "number" && Number.isFinite(value));
}

function validSourceUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.search && !url.hash;
  } catch { return false; }
}

function sourceBookmakerMatches(value: string | undefined, bookmaker: Bookmaker): boolean {
  if (value === undefined) return true;
  const key = value.trim().toLowerCase();
  return key === bookmaker;
}

function parseDecimalOdds(value: string | number): number | undefined {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  if (typeof value === "string" && !/^\d+(?:\.\d+)?$/.test(value.trim())) return undefined;
  const parsed = typeof value === "number" ? value : Number(value.trim());
  return Number.isFinite(parsed) && parsed > 1 ? parsed : undefined;
}

function classifyOddsAvailability(value: string | number): "open" | "not_opened" | "invalid" {
  if (typeof value === "string" && value.trim() === "-") return "not_opened";
  return parseDecimalOdds(value) === undefined ? "invalid" : "open";
}

/**
 * Captures raw bookmaker labels without guessing their meaning.
 * Only exact, verified registry matches are emitted as accepted selections;
 * every unknown/conflicted label is returned in quarantine with its provenance.
 */
export function captureBookmakerSnapshot(
  snapshot: RawBookmakerSnapshot,
  _registry: BettingMappingRegistry
): BookmakerSnapshotCapture {
  if (!snapshot || !BOOKMAKERS.includes(snapshot.bookmaker) ||
      !validText(snapshot.sourceEventId) ||
      !validText(snapshot.payloadVersion) ||
      !["operator_native", "aggregator_normalized"].includes(snapshot.labelProvenance) ||
      !validSourceUrl(snapshot.sourceUrl) ||
      !/^[a-f0-9]{64}$/i.test(snapshot.payloadHash) ||
      !validIsoTimestamp(snapshot.fetchedAt) ||
      !Array.isArray(snapshot.markets) || snapshot.markets.length === 0) {
    return { status: "invalid_snapshot", reason: "Snapshot identity, timestamp, version or markets are invalid", accepted: [], quarantined: [] };
  }

  const accepted: CapturedBookmakerSelection[] = [];
  const quarantined: QuarantinedBookmakerSelection[] = [];

  for (const market of snapshot.markets) {
    if (!market || !validText(market.name) || !Array.isArray(market.selections) ||
        (market.sourceBookmakerKey !== undefined && !validText(market.sourceBookmakerKey)) ||
        (market.sourceMarketId !== undefined && !validText(market.sourceMarketId)) ||
        (market.period !== undefined && !validText(market.period)) ||
        (market.shape !== undefined && !validText(market.shape)) ||
        !validOptionalLine(market.line) || !validOptionalLine(market.firstHalfLine) ||
        !validOptionalLine(market.secondHalfLine) ||
        ((market.firstHalfLine === undefined) !== (market.secondHalfLine === undefined))) {
      return { status: "invalid_snapshot", reason: "A market has no valid name or selections array", accepted: [], quarantined: [] };
    }
    for (const selection of market.selections) {
      if (!selection || !validText(selection.name) ||
          (selection.sourceSelectionId !== undefined && !validText(selection.sourceSelectionId)) ||
          (typeof selection.odds !== "string" && typeof selection.odds !== "number")) {
        return { status: "invalid_snapshot", reason: "A selection has an invalid name or odds value", accepted: [], quarantined: [] };
      }

      const sourceIdentityValid = sourceBookmakerMatches(market.sourceBookmakerKey, snapshot.bookmaker);
      const mapping: MarketMappingResult = !sourceIdentityValid
        ? { status: "unknown" as const, reason: "Provider bookmaker key does not match the declared bookmaker" }
        : snapshot.labelProvenance === "aggregator_normalized"
          ? { status: "unknown" as const, reason: "Aggregator-normalized labels are not operator-native evidence" }
          : { status: "unknown" as const, reason: "Operator-native provenance cannot be asserted at the generic capture boundary" };
      const oddsAvailability = classifyOddsAvailability(selection.odds);
      const oddsDecimal = parseDecimalOdds(selection.odds);
      if (mapping.status !== "matched" || !mapping.marketId || !mapping.selectionId || oddsAvailability !== "open" || oddsDecimal === undefined) {
        quarantined.push({
          bookmaker: snapshot.bookmaker,
          sourceEventId: snapshot.sourceEventId,
          fetchedAt: snapshot.fetchedAt,
          payloadVersion: snapshot.payloadVersion,
          sourceUrl: snapshot.sourceUrl,
          payloadHash: snapshot.payloadHash,
          labelProvenance: snapshot.labelProvenance,
          rawMarketName: market.name,
          rawSelectionName: selection.name,
          rawOdds: selection.odds,
          oddsAvailability: oddsAvailability === "not_opened" ? "not_opened" : "invalid",
          ...(oddsAvailability === "not_opened" ? { oddsSignal: "operator_unpriced_high_likelihood" as const } : {}),
          ...(market.sourceBookmakerKey !== undefined ? { sourceBookmakerKey: market.sourceBookmakerKey } : {}),
          ...(market.sourceMarketId !== undefined ? { sourceMarketId: market.sourceMarketId } : {}),
          ...(selection.sourceSelectionId !== undefined ? { sourceSelectionId: selection.sourceSelectionId } : {}),
          ...(market.period !== undefined ? { period: market.period } : {}),
          ...(market.shape !== undefined ? { shape: market.shape } : {}),
          ...(market.line !== undefined ? { line: market.line } : {}),
          ...(market.firstHalfLine !== undefined ? { firstHalfLine: market.firstHalfLine } : {}),
          ...(market.secondHalfLine !== undefined ? { secondHalfLine: market.secondHalfLine } : {}),
          reason: !sourceIdentityValid ? "Provider bookmaker key does not match the declared bookmaker" : snapshot.labelProvenance === "aggregator_normalized" ? "Aggregator-normalized labels are not operator-native evidence" : oddsAvailability === "invalid" && mapping.status === "matched" ? "Odds must be a finite decimal price greater than 1" : mapping.reason ?? "No verified canonical mapping",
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
        labelProvenance: snapshot.labelProvenance,
        rawMarketName: market.name,
        rawSelectionName: selection.name,
        rawOdds: selection.odds,
        ...(market.sourceBookmakerKey !== undefined ? { sourceBookmakerKey: market.sourceBookmakerKey } : {}),
        ...(market.sourceMarketId !== undefined ? { sourceMarketId: market.sourceMarketId } : {}),
        ...(selection.sourceSelectionId !== undefined ? { sourceSelectionId: selection.sourceSelectionId } : {}),
        ...(market.period !== undefined ? { period: market.period } : {}),
        ...(market.shape !== undefined ? { shape: market.shape } : {}),
        ...(market.line !== undefined ? { line: market.line } : {}),
        ...(market.firstHalfLine !== undefined ? { firstHalfLine: market.firstHalfLine } : {}),
        ...(market.secondHalfLine !== undefined ? { secondHalfLine: market.secondHalfLine } : {}),
        oddsDecimal,
        oddsAvailability: "open",
        marketId: mapping.marketId,
        selectionId: mapping.selectionId
      });
    }
  }

  return { status: "captured", accepted, quarantined };
}
