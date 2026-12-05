import { describe, expect, it, vi } from "vitest";
import { BsdApiError, createBsdApiClient } from "../src/domain/bets/bsd-api-client.js";

describe("BSD API client", () => {
  it("sends the token in the Authorization header and returns quota metadata", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(
      JSON.stringify({ count: 1, results: [{ id: 5 }] }),
      { status: 200, headers: { "RateLimit": '"football";r=7000;t=600', "RateLimit-Policy": '"football";q=7500;w=86400' } }
    ));
    const client = createBsdApiClient({ token: "secret-token", fetcher });
    const result = await client.get<{ count: number }>("/api/v2/events/?limit=1");
    expect(fetcher).toHaveBeenCalledOnce();
    const [url, init] = fetcher.mock.calls[0]!;
    expect(String(url)).toBe("https://sports.bzzoiro.com/api/v2/events/?limit=1");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Token secret-token");
    expect(result.data.count).toBe(1);
    expect(result.rateLimit).toContain("r=7000");
  });

  it("surfaces rate-limit retry guidance without retrying", async () => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(
      JSON.stringify({ detail: "Daily quota exhausted" }),
      { status: 429, headers: { "Retry-After": "3600" } }
    ));
    const client = createBsdApiClient({ token: "secret-token", fetcher });
    await expect(client.get("/events/")).rejects.toMatchObject({
      name: "BsdApiError", status: 429, retryAfterSeconds: 3600
    });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it("rejects missing credentials, unsafe paths, and non-HTTPS API roots", async () => {
    expect(() => createBsdApiClient({ token: " " })).toThrow();
    expect(() => createBsdApiClient({ token: "x", baseUrl: "http://sports.bzzoiro.com/api/v2/" })).toThrow();
    expect(() => createBsdApiClient({ token: "x", baseUrl: "https://evil.example/api/v2/" })).toThrow();
    expect(() => createBsdApiClient({ token: "x", baseUrl: "https://user:pass@sports.bzzoiro.com/api/v2/" })).toThrow();
    expect(() => createBsdApiClient({ token: "x", baseUrl: "https://sports.bzzoiro.com:8443/api/v2/" })).toThrow();
    expect(() => createBsdApiClient({ token: "x", baseUrl: "https://sports.bzzoiro.com/api/v2/?redirect=1" })).toThrow();
    const client = createBsdApiClient({ token: "x" });
    await expect(client.get("https://evil.example/events/")).rejects.toThrow();
    await expect(client.get("/../private")).rejects.toThrow();
  });

  it("exposes typed API errors", () => {
    const error = new BsdApiError("No access", 401, null, { detail: "No access" });
    expect(error).toBeInstanceOf(Error);
    expect(error.status).toBe(401);
  });

  it("parses BSD remaining quota metadata without guessing when absent", async () => {
    const { parseBsdRateLimitRemaining } = await import("../src/domain/bets/bsd-api-client.js");
    expect(parseBsdRateLimitRemaining('"football";r=7000;t=600')).toBe(7000);
    expect(parseBsdRateLimitRemaining("remaining=0")).toBe(0);
    expect(parseBsdRateLimitRemaining(null)).toBeNull();
    expect(parseBsdRateLimitRemaining("unrecognized")).toBeNull();
  });

});
