"use strict";

function combinations(items, size, start = 0, prefix = [], output = []) {
  if (prefix.length === size) { output.push(prefix); return output; }
  for (let i = start; i <= items.length - (size - prefix.length); i++) {
    combinations(items, size, i + 1, [...prefix, items[i]], output);
  }
  return output;
}

function validateSelections(selections) {
  if (!Array.isArray(selections) || selections.length === 0) return { valid: false, reason: "selections_required" };
  const ids = new Set();
  for (const selection of selections) {
    if (!selection || typeof selection !== "object") return { valid: false, reason: "invalid_selection" };
    const id = String(selection.id || "").trim();
    const odds = Number(selection.odds);
    if (!id || ids.has(id)) return { valid: false, reason: "missing_or_duplicate_selection_id" };
    if (!Number.isFinite(odds) || odds <= 1) return { valid: false, reason: "invalid_decimal_odds" };
    if (!selection.matchId || !selection.marketId || !selection.outcomeId) return { valid: false, reason: "selection_identity_incomplete" };
    ids.add(id);
  }
  return { valid: true };
}

function buildCoupon({ selections, mode = "misli", stake, systemSizes = [] }) {
  const validation = validateSelections(selections);
  if (!validation.valid) return { status: "invalid", reason: validation.reason };
  const unitStake = Number(stake);
  if (!Number.isFinite(unitStake) || unitStake <= 0) return { status: "invalid", reason: "invalid_stake" };
  if (mode === "misli") {
    const combinedOdds = selections.reduce((product, item) => product * Number(item.odds), 1);
    return {
      status: "ready", mode, selectionCount: selections.length, columnCount: 1,
      unitStake, totalStake: unitStake, combinedOdds,
      potentialReturn: unitStake * combinedOdds,
      columns: [{ selections: selections.map(item => item.id), odds: combinedOdds, stake: unitStake }]
    };
  }
  if (mode !== "system") return { status: "invalid", reason: "unsupported_coupon_mode" };
  const sizes = [...new Set((Array.isArray(systemSizes) ? systemSizes : []).map(Number))].filter(size => Number.isInteger(size) && size >= 1 && size <= selections.length).sort((a,b)=>a-b);
  if (!sizes.length) return { status: "invalid", reason: "valid_system_sizes_required" };
  const columns = sizes.flatMap(size => combinations(selections, size).map(group => ({
    selections: group.map(item => item.id),
    odds: group.reduce((product, item) => product * Number(item.odds), 1),
    stake: unitStake
  })));
  const totalStake = columns.length * unitStake;
  const potentialReturn = columns.reduce((sum, column) => sum + column.odds * column.stake, 0);
  return {
    status: "ready", mode, selectionCount: selections.length, columnCount: columns.length,
    unitStake, totalStake, potentialReturn, columns
  };
}

module.exports = { combinations, validateSelections, buildCoupon };
