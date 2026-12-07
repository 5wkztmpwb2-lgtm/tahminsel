import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { BettingMappingRegistry } from "../src/domain/bets/mapping-registry.js";
import { captureRawBookmakerResponse } from "../src/domain/bets/raw-bookmaker-response-adapter.js";

import type { CanonicalMarket, SourceMarketLabel } from "../src/domain/bets/types.js";

const evidence = { bookmaker: "iddaa" as const, sourceUrl: "https://www.iddaa.com/yardim/futbol", checkedAt: "2026-12-04T00:00:00Z" };
const market: CanonicalMarket = { id: "match-result", family: "match_result", labelTr: "Maç Sonucu", verification: "verified", evidence: [evidence], selections: [{ id: "1", labelTr: "Ev Sahibi", verification: "verified", evidence: [evidence] }] };
const mapping: SourceMarketLabel = { bookmaker: "iddaa", rawMarketName: "Maç Sonucu", rawSelectionName: "1", marketId: "match-result", selectionId: "1", verification: "verified", evidence: [evidence] };
const registry = new BettingMappingRegistry([mapping], [market]);
const bytes = new TextEncoder().encode('{"markets":[{"name":"Maç Sonucu","selections":[{"name":"1","odds":"2.15"}]}]}');

describe("raw bookmaker response adapter", () => {
  it("hashes exact response bytes but never self-asserts operator-native provenance", () => {
    const result = captureRawBookmakerResponse({
      bookmaker: "iddaa",
      sourceEventId: "event-42",
      fetchedAt: "2026-12-04T10:00:00Z",
      payloadVersion: "provider-v1",
      sourceUrl: "https://feed.example.test/v1/odds",
      responseBody: bytes,
      parseMarkets: raw => {
        const parsed = JSON.parse(new TextDecoder().decode(raw)) as { markets: Array<{ name: string; selections: Array<{ name: string; odds: string }> }> };
        return parsed.markets;
      }
    }, registry);

    expect(result.status).toBe("captured");
    if (result.status !== "captured") return;
    expect(result.accepted).toHaveLength(0);
    expect(result.quarantined).toHaveLength(1);
    expect(result.quarantined[0]).toMatchObject({
      bookmaker: "iddaa",
      labelProvenance: "aggregator_normalized",
      rawMarketName: "Maç Sonucu",
      rawSelectionName: "1",
      payloadHash: createHash("sha256").update(bytes).digest("hex"),
      mappingStatus: "unknown",
      reason: "Aggregator-normalized labels are not operator-native evidence"
    });
  });

  it("preserves aggregator classification even when labels match a verified operator mapping", () => {
    const result = captureRawBookmakerResponse({
      bookmaker: "iddaa",
      sourceEventId: "event-42",
      fetchedAt: "2026-12-04T10:00:00Z",
      payloadVersion: "odds-api-v3",
      sourceUrl: "https://feed.example.test/v3/odds",
      responseBody: bytes,
      parseMarkets: () => [{ name: "Maç Sonucu", sourceBookmakerKey: "Iddaa", shape: "moneyline", period: "full_time", selections: [{ name: "1", odds: "2.15" }] }]
    }, registry);

    expect(result.status).toBe("captured");
    if (result.status !== "captured") return;
    expect(result.accepted).toHaveLength(0);
    expect(result.quarantined).toHaveLength(1);
    expect(result.quarantined[0]).toMatchObject({
      labelProvenance: "aggregator_normalized",
      rawMarketName: "Maç Sonucu",
      rawSelectionName: "1",
      mappingStatus: "unknown",
      reason: "Aggregator-normalized labels are not operator-native evidence"
    });
  });

  it("does not invent accepted selections for unverified labels", () => {
    const result = captureRawBookmakerResponse({
      bookmaker: "iddaa",
      sourceEventId: "event-42",
      fetchedAt: "2026-12-04T10:00:00Z",
      payloadVersion: "provider-v1",
      sourceUrl: "https://feed.example.test/v1/odds",
      responseBody: bytes,
      parseMarkets: () => [{ name: "Bilinmeyen Market", selections: [{ name: "Bilinmeyen Seçim", odds: "2.15" }] }]
    }, registry);
    expect(result.status).toBe("captured");
    if (result.status !== "captured") return;
    expect(result.accepted).toHaveLength(0);
    expect(result.quarantined).toHaveLength(1);
  });

  it("rejects empty bodies and parser failures without accepting data", () => {
    const base = {
      bookmaker: "iddaa" as const,
      sourceEventId: "event-42",
      fetchedAt: "2026-12-04T10:00:00Z",
      payloadVersion: "provider-v1",
      sourceUrl: "https://feed.example.test/v1/odds",
      parseMarkets: () => [{ name: "Maç Sonucu", selections: [{ name: "1", odds: "2.15" }] }]
    };
    expect(captureRawBookmakerResponse({ ...base, responseBody: new Uint8Array() }, registry).status).toBe("invalid_snapshot");
    expect(captureRawBookmakerResponse({ ...base, responseBody: bytes, parseMarkets: () => { throw new Error("bad payload"); } }, registry)).toMatchObject({ status: "invalid_snapshot", accepted: [], quarantined: [] });
  });
  it("preserves raw 0 and X draw aliases in quarantine instead of silently rewriting feed labels", () => {
    const result = captureRawBookmakerResponse({
      bookmaker: "iddaa",
      sourceEventId: "event-draw-aliases",
      fetchedAt: "2026-12-04T10:00:00Z",
      payloadVersion: "provider-v1",
      sourceUrl: "https://feed.example.test/v1/odds",
      responseBody: bytes,
      parseMarkets: () => [{
        name: "Maç Sonucu",
        selections: [
          { name: "0", odds: "3.10" },
          { name: "X", odds: "3.10" }
        ]
      }]
    }, registry);

    expect(result.status).toBe("captured");
    if (result.status !== "captured") return;
    expect(result.accepted).toHaveLength(0);
    expect(result.quarantined).toHaveLength(2);
    expect(result.quarantined.map(item => item.rawSelectionName)).toEqual(["0", "X"]);
    expect(result.quarantined.every(item =>
      item.mappingStatus === "unknown" &&
      item.reason === "Aggregator-normalized labels are not operator-native evidence"
    )).toBe(true);
  });


  it("keeps the disputed first-half result + BTTS label quarantined even if payload fields claim native provenance", () => {
    const result = captureRawBookmakerResponse({
      bookmaker: "iddaa",
      sourceEventId: "event-conflicted-market",
      fetchedAt: "2026-12-04T10:00:00Z",
      payloadVersion: "provider-v1",
      sourceUrl: "https://feed.example.test/v1/odds",
      responseBody: new TextEncoder().encode(JSON.stringify({
        labelProvenance: "operator_native",
        bookmaker: "iddaa",
        markets: [{
          name: "İlk Yarı Sonucu ve İlk Yarı Karşılıklı Gol",
          sourceBookmakerKey: "iddaa",
          sourceMarketId: "first-half-result-btts",
          period: "first_half",
          selections: [{ name: "2 ve Yok", sourceSelectionId: "2-no", odds: "2.15" }],
        }],
      })),
      parseMarkets: raw => {
        const parsed = JSON.parse(new TextDecoder().decode(raw)) as {
          markets: Array<{
            name: string;
            sourceBookmakerKey: string;
            sourceMarketId: string;
            period: string;
            selections: Array<{ name: string; sourceSelectionId: string; odds: string }>;
          }>;
        };
        return parsed.markets;
      },
    }, registry);

    expect(result.status).toBe("captured");
    if (result.status !== "captured") return;
    expect(result.accepted).toHaveLength(0);
    expect(result.quarantined).toHaveLength(1);
    expect(result.quarantined[0]).toMatchObject({
      labelProvenance: "aggregator_normalized",
      rawMarketName: "İlk Yarı Sonucu ve İlk Yarı Karşılıklı Gol",
      rawSelectionName: "2 ve Yok",
      sourceBookmakerKey: "iddaa",
      sourceMarketId: "first-half-result-btts",
      sourceSelectionId: "2-no",
      mappingStatus: "unknown",
      reason: "Aggregator-normalized labels are not operator-native evidence",
    });
  });

});
