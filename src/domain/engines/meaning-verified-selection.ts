import type { MeaningVerifiedSelection } from "./bot-contracts.js";

const issuedSelections = new WeakSet<object>();

/** Runtime provenance check; plain objects and copied/spread objects are rejected. */
export function isRuntimeIssuedMeaningSelection(value: unknown): value is MeaningVerifiedSelection {
  return typeof value === "object" && value !== null && issuedSelections.has(value);
}

/**
 * No production issuer is exposed yet: the current ingestion layer only
 * captures aggregator-normalized labels. An operator-native adapter must be
 * implemented before it can mint bot-facing selections.
 */
export function issueMeaningSelectionForTests<T extends MeaningVerifiedSelection>(selection: T): T {
  if (process.env.NODE_ENV !== "test") {
    throw new Error("Test meaning-selection issuer is unavailable outside test runs");
  }
  issuedSelections.add(selection);
  return selection;
}
