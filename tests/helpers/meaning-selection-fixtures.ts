import { issueMeaningSelectionForTests } from "../../src/domain/engines/meaning-verified-selection.js";
import type { MeaningVerifiedSelection } from "../../src/domain/engines/bot-contracts.js";

/** Marks synthetic selections as issued test fixtures without weakening production checks. */
export function issueTestSelections<T extends MeaningVerifiedSelection>(selections: readonly T[]): T[] {
  return selections.map((selection) => issueMeaningSelectionForTests(selection));
}
