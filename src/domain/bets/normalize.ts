import type { MarketMappingResult } from "./types.js";

const HFT_ALIASES: Record<string, string> = {
  "1/1": "1-1", "1-0": "1-X", "1/X": "1-X", "1/2": "1-2",
  "0/1": "X-1", "X/1": "X-1", "0/0": "X-X", "X/0": "X-X", "X/X": "X-X",
  "0/2": "X-2", "X/2": "X-2",
  "2/1": "2-1", "2/0": "2-X", "2/X": "2-X", "2/2": "2-2"
};

/**
 * Normalize only known, explicit half-time/full-time spellings.
 * The operator and market must be selected by the caller; this function does not
 * infer that an arbitrary slash-delimited string is an HFT selection.
 */
export function normalizeHalfTimeFullTimeSelection(raw: string): MarketMappingResult {
  const key = raw.trim().toUpperCase().replace(/\s+/g, "");
  const selectionId = HFT_ALIASES[key];
  if (!selectionId) {
    return { status: "unknown", reason: `Unrecognized half-time/full-time selection: ${raw}` };
  }
  return { status: "matched", marketId: "half-time-full-time", selectionId };
}

export function normalizeBinaryYesNo(raw: string): "yes" | "no" | null {
  const key = raw.trim().toLocaleLowerCase("tr-TR");
  if (["var", "evet", "yes"].includes(key)) return "yes";
  if (["yok", "hayır", "hayir", "no"].includes(key)) return "no";
  return null;
}
