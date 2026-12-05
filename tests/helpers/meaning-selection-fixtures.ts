import { issueMeaningSelectionForTests } from "../../src/domain/engines/meaning-verified-selection.js";
import type { MeaningVerifiedSelection } from "../../src/domain/engines/bot-contracts.js";

/** Marks synthetic selections as issued test fixtures without weakening production checks. */
export function issueTestSelections(selections: readonly MeaningVerifiedSelection[]): void {
  for (const selection of selections) issueMeaningSelectionForTests(selection);
}
