export interface BsdApiClientOptions {
  token: string;
  baseUrl?: string;
  fetcher?: typeof fetch;
  /** Abort a stalled provider request rather than leaving an archive worker hanging indefinitely. */
  timeoutMs?: number;
}

export interface BsdApiResponse<T> {
  data: T;
  rateLimit: string | null;
  rateLimitPolicy: string | null;
}


/** Parses the remaining-request count from RFC-style BSD RateLimit metadata. */
export function parseBsdRateLimitRemaining(value: string | null): number | null {
  if (!value) return null;
  const match = value.match(/(?:^|[;,]\s*)(?:r|remaining)\s*=\s*"?([0-9]+)"?(?=\s*(?:[;,]|$))/i);
  if (!match) return null;
  const remaining = Number(match[1]);
  return Number.isSafeInteger(remaining) && remaining >= 0 ? remaining : null;
}

export class BsdApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfterSeconds: number | null,
    readonly responseBody: unknown
  ) {
    super(message);
    this.name = "BsdApiError";
  }
}

/**
 * Minimal read-only BSD Football v2 transport.
 * Tokens are sent only in the Authorization header, never in URLs or logs.
 * 429 responses are surfaced to the caller; this client never retries blindly.
 */
export function createBsdApiClient(options: BsdApiClientOptions) {
  const token = options.token.trim();
  if (!token) throw new Error("BSD API token is required");

  const baseUrl = new URL(options.baseUrl ?? "https://sports.bzzoiro.com/api/v2/");
  if (baseUrl.protocol !== "https:" || baseUrl.hostname !== "sports.bzzoiro.com" ||
      baseUrl.port.length > 0 || baseUrl.username.length > 0 || baseUrl.password.length > 0 ||
      baseUrl.pathname !== "/api/v2/" || baseUrl.search.length > 0 || baseUrl.hash.length > 0) {
    throw new Error("BSD baseUrl must be the official HTTPS Football v2 API root");
  }
  const fetcher = options.fetcher ?? fetch;
  const timeoutMs = options.timeoutMs ?? 30_000;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs <= 0) throw new Error("timeoutMs must be a positive safe integer");

  return {
    async get<T>(path: string): Promise<BsdApiResponse<T>> {
      if (!path.startsWith("/") || path.startsWith("//") || path.includes("..") || path.includes("#")) {
        throw new Error("BSD API path must be a safe absolute path under the API root");
      }
      const relativePath = path.startsWith("/api/v2/") ? path.slice("/api/v2/".length) : path.slice(1);
      const url = new URL(relativePath, baseUrl);
      if (url.origin !== baseUrl.origin || !url.pathname.startsWith(baseUrl.pathname)) {
        throw new Error("BSD API path escaped the API root");
      }

      const response = await fetcher(url, {
        method: "GET",
        headers: { Authorization: `Token ${token}`, Accept: "application/json" },
        signal: AbortSignal.timeout(timeoutMs)
      });
      const raw = await response.text();
      let body: unknown = null;
      if (raw.length > 0) {
        try { body = JSON.parse(raw) as unknown; }
        catch { body = raw; }
      }

      if (!response.ok) {
        const detail = typeof body === "object" && body !== null && "detail" in body
          ? String((body as { detail: unknown }).detail)
          : `BSD API request failed with HTTP ${response.status}`;
        const retryAfter = response.headers.get("Retry-After");
        throw new BsdApiError(
          detail,
          response.status,
          retryAfter !== null && Number.isFinite(Number(retryAfter)) ? Number(retryAfter) : null,
          body
        );
      }

      return {
        data: body as T,
        rateLimit: response.headers.get("RateLimit"),
        rateLimitPolicy: response.headers.get("RateLimit-Policy")
      };
    }
  };
}
