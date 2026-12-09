"use strict";
const identity = require("./canonical-match-identity");

const ALLOWED_STATES = new Set(["observed", "unavailable", "not_provided"]);
const ALLOWED_PERIODS = new Set(["match", "first_half", "second_half", "extra_time", "penalties"]);
const ALLOWED_SIDES = new Set(["home", "away", "match", "none"]);

function normalizeObservation(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { status: "quarantined", reason: "record_not_object" };
  }
  const required = ["matchUuid", "provider", "providerEntityId", "field", "observedAt"];
  const missing = required.filter(key => input[key] === undefined || input[key] === null || !String(input[key]).trim());
  if (missing.length) return { status: "quarantined", reason: "missing_required_fields", fields: missing };

  const state = input.state || "observed";
  if (!ALLOWED_STATES.has(state)) return { status: "quarantined", reason: "invalid_state" };
  const period = input.period || "match";
  if (!ALLOWED_PERIODS.has(period)) return { status: "quarantined", reason: "invalid_period" };
  const participant = input.participant || "none";
  if (!ALLOWED_SIDES.has(participant)) return { status: "quarantined", reason: "invalid_participant" };
  if (state === "observed" && !Object.prototype.hasOwnProperty.call(input, "value")) {
    return { status: "quarantined", reason: "observed_value_missing" };
  }
  if (state !== "observed" && Object.prototype.hasOwnProperty.call(input, "value") && input.value !== null) {
    return { status: "quarantined", reason: "non_observed_state_must_not_carry_value" };
  }
  const observedAt = new Date(input.observedAt);
  if (!Number.isFinite(observedAt.getTime())) return { status: "quarantined", reason: "invalid_observed_at" };
  if (input.sourceUpdatedAt && !Number.isFinite(new Date(input.sourceUpdatedAt).getTime())) {
    return { status: "quarantined", reason: "invalid_source_updated_at" };
  }

  const envelope = {
    matchUuid: String(input.matchUuid).trim(),
    provider: String(input.provider).trim(),
    providerEntityId: String(input.providerEntityId).trim(),
    field: String(input.field).trim(),
    period,
    participant,
    state,
    value: state === "observed" ? input.value : null,
    unit: input.unit == null ? null : String(input.unit),
    observedAt: observedAt.toISOString(),
    sourceUpdatedAt: input.sourceUpdatedAt ? new Date(input.sourceUpdatedAt).toISOString() : null,
    schemaVersion: Number.isInteger(input.schemaVersion) && input.schemaVersion > 0 ? input.schemaVersion : 1
  };
  envelope.idempotencyKey = identity.buildObservationIdempotencyKey(envelope);
  return { status: "normalized", observation: envelope };
}

function ingestObservations(records, existingKeys = new Set()) {
  if (!Array.isArray(records)) throw new TypeError("records must be an array");
  const seen = new Set(existingKeys);
  const results = records.map((record, index) => {
    const normalized = normalizeObservation(record);
    if (normalized.status !== "normalized") return { index, ...normalized };
    const key = normalized.observation.idempotencyKey;
    if (seen.has(key)) return { index, status: "duplicate", reason: "observation_already_ingested", idempotencyKey: key };
    seen.add(key);
    return { index, status: "accepted", observation: normalized.observation };
  });
  const counts = results.reduce((acc, row) => {
    acc[row.status] = (acc[row.status] || 0) + 1;
    return acc;
  }, {});
  return { results, counts, idempotencyKeys: seen };
}

module.exports = { normalizeObservation, ingestObservations, ALLOWED_STATES, ALLOWED_PERIODS, ALLOWED_SIDES };
