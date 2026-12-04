import type { CanonicalMarket, SourceMarketLabel } from "./types.js";

export interface MappingValidation { ready: boolean; reason?: string }

const OFFICIAL_BOOKMAKER_DOMAINS: Readonly<Record<SourceMarketLabel["bookmaker"], string>> = {
  nesine: "nesine.com",
  iddaa: "iddaa.com",
  bilyoner: "bilyoner.com",
  oley: "oley.com",
  misli: "misli.com",
};

function isOfficialBookmakerUrl(bookmaker: SourceMarketLabel["bookmaker"], sourceUrl: string): boolean {
  try {
    const url = new URL(sourceUrl);
    const host = url.hostname.toLocaleLowerCase("en-US");
    const domain = OFFICIAL_BOOKMAKER_DOMAINS[bookmaker];
    return url.protocol === "https:" &&
      url.username.length === 0 && url.password.length === 0 && url.port.length === 0 &&
      url.search.length === 0 && url.hash.length === 0 &&
      (host === domain || host.endsWith(`.${domain}`));
  } catch {
    return false;
  }
}

type EvidenceRecord = { bookmaker: SourceMarketLabel["bookmaker"]; sourceUrl: string; checkedAt: string };

function isBookmaker(value: unknown): value is SourceMarketLabel["bookmaker"] {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(OFFICIAL_BOOKMAKER_DOMAINS, value);
}

function isIsoTimestamp(value: string): boolean {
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

export function isEuropeanHalfLine(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0.5 &&
    Number.isInteger(value * 2) && Math.abs(value * 2 % 2) === 1;
}
function isEvidenceRecord(value: unknown): value is EvidenceRecord {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  return isBookmaker(item.bookmaker) &&
    typeof item.sourceUrl === "string" &&
    typeof item.checkedAt === "string";
}

function isEvidenceList(value: unknown): value is EvidenceRecord[] {
  return Array.isArray(value) && value.every(isEvidenceRecord);
}

/** Fail closed: malformed runtime data is rejected before any nested access. */
export function validateProductionMapping(mapping: SourceMarketLabel, catalog: readonly CanonicalMarket[]): MappingValidation {
  if (typeof mapping !== "object" || mapping === null ||
      typeof mapping.rawMarketName !== "string" || typeof mapping.rawSelectionName !== "string" ||
      typeof mapping.marketId !== "string" || typeof mapping.selectionId !== "string" ||
      !isBookmaker(mapping.bookmaker) || !isEvidenceList(mapping.evidence) ||
      !Array.isArray(catalog)) {
    return { ready: false, reason: "Mapping or catalog data is malformed" };
  }
  if (!mapping.rawMarketName.trim() || !mapping.rawSelectionName.trim()) {
    return { ready: false, reason: "Raw source market and selection labels are required" };
  }
  const matchingMarkets = catalog.filter((item: CanonicalMarket) =>
    typeof item === "object" && item !== null && item.id === mapping.marketId
  );
  if (matchingMarkets.length !== 1) {
    return { ready: false, reason: matchingMarkets.length === 0
      ? "Canonical market does not exist or is malformed"
      : "Canonical market ID is ambiguous" };
  }
  const market = matchingMarkets[0]!;
  if (market.linePolicy !== undefined && market.linePolicy !== "european_half") {
    return { ready: false, reason: "Canonical market line policy is unsupported" };
  }
  if (mapping.line !== undefined && (!isEuropeanHalfLine(mapping.line) || market.linePolicy !== "european_half")) {
    return { ready: false, reason: "Mapping line must follow the canonical European half-line policy" };
  }
  if (!Array.isArray(market.selections)) return { ready: false, reason: "Canonical market does not exist or is malformed" };
  const matchingSelections = market.selections.filter((item: CanonicalMarket["selections"][number]) =>
    typeof item === "object" && item !== null && item.id === mapping.selectionId
  );
  if (matchingSelections.length !== 1) {
    return { ready: false, reason: matchingSelections.length === 0
      ? "Canonical selection does not exist or is malformed"
      : "Canonical selection ID is ambiguous" };
  }
  const selection = matchingSelections[0]!;
  if (!isEvidenceList(selection.evidence)) return { ready: false, reason: "Canonical selection does not exist or is malformed" };
  if (mapping.verification !== "verified" || market.verification !== "verified" || selection.verification !== "verified") {
    return { ready: false, reason: "Mapping, market, and selection must all be verified" };
  }
  if (market.evidence !== undefined && !isEvidenceList(market.evidence)) {
    return { ready: false, reason: "Canonical market evidence is malformed" };
  }
  const marketEvidence = (market.evidence ?? []).filter((item: EvidenceRecord) => item.bookmaker === mapping.bookmaker);
  const selectionEvidence = selection.evidence.filter((item: EvidenceRecord) => item.bookmaker === mapping.bookmaker);
  if (mapping.evidence.length === 0 || marketEvidence.length === 0 || selectionEvidence.length === 0) {
    return { ready: false, reason: "Bookmaker-specific evidence is required on mapping, market, and selection" };
  }
  const evidence = [...mapping.evidence, ...marketEvidence, ...selectionEvidence];
  if (evidence.some((item: EvidenceRecord) =>
    !isOfficialBookmakerUrl(mapping.bookmaker, item.sourceUrl) ||
    !isIsoTimestamp(item.checkedAt) ||
    item.bookmaker !== mapping.bookmaker,
  )) return { ready: false, reason: "Evidence must use the bookmaker's official domain and a valid checked-at timestamp" };
  return { ready: true };
}

/** Detect one raw operator label being assigned to multiple canonical outcomes. */
export function findConflictingRawLabels(mappings: readonly SourceMarketLabel[]): SourceMarketLabel[] {
  if (!Array.isArray(mappings)) return [];
  const validMappings = mappings.filter((mapping): mapping is SourceMarketLabel =>
    typeof mapping === "object" && mapping !== null &&
    ["nesine", "iddaa", "bilyoner", "oley", "misli"].includes(mapping.bookmaker) &&
    typeof mapping.rawMarketName === "string" && mapping.rawMarketName.trim().length > 0 &&
    typeof mapping.rawSelectionName === "string" && mapping.rawSelectionName.trim().length > 0 &&
    typeof mapping.marketId === "string" && mapping.marketId.length > 0 &&
    typeof mapping.selectionId === "string" && mapping.selectionId.length > 0,
  );
  const keyOf = (mapping: SourceMarketLabel): string => [
    mapping.bookmaker,
    mapping.rawMarketName.trim().toLocaleLowerCase("tr-TR").replace(/\s+/g, " "),
    mapping.rawSelectionName.trim().toLocaleLowerCase("tr-TR").replace(/\s+/g, " "),
    mapping.line === undefined ? "*" : String(mapping.line),
  ].join("::");
  const destinations = new Map<string, Set<string>>();
  for (const mapping of validMappings) {
    const key = keyOf(mapping);
    const destination = `${mapping.marketId}::${mapping.selectionId}`;
    const set = destinations.get(key) ?? new Set<string>();
    set.add(destination);
    destinations.set(key, set);
  }
  return validMappings.filter((mapping) => (destinations.get(keyOf(mapping))?.size ?? 0) > 1);
}


/** Checks that market and every selection carry valid bookmaker-specific official evidence. */
export function hasVerifiedCatalogEvidence(
  market: CanonicalMarket,
  bookmaker: SourceMarketLabel["bookmaker"],
): boolean {
  if (typeof market !== "object" || market === null ||
      market.verification !== "verified" || !Array.isArray(market.selections) ||
      market.selections.length === 0 ||
      market.selections.some((selection) => typeof selection.id !== "string" || !selection.id.trim()) ||
      new Set(market.selections.map((selection) => selection.id)).size !== market.selections.length ||
      (market.evidence !== undefined && !isEvidenceList(market.evidence))) return false;
  const marketEvidence = (market.evidence ?? []).filter((item: EvidenceRecord) => item.bookmaker === bookmaker);
  if (marketEvidence.length === 0) return false;
  return marketEvidence.every((item: EvidenceRecord) =>
    isOfficialBookmakerUrl(bookmaker, item.sourceUrl) && isIsoTimestamp(item.checkedAt)
  ) && market.selections.every((selection) => {
    if (typeof selection !== "object" || selection === null ||
        selection.verification !== "verified" || !isEvidenceList(selection.evidence)) return false;
    const selectionEvidence = selection.evidence.filter((item: EvidenceRecord) => item.bookmaker === bookmaker);
    return selectionEvidence.length > 0 && selectionEvidence.every((item: EvidenceRecord) =>
      isOfficialBookmakerUrl(bookmaker, item.sourceUrl) && isIsoTimestamp(item.checkedAt)
    );
  });
}
