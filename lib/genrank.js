// Server-side GenRank API v2 client.
// - Reads GENRANK_API_KEY from the server environment only (never sent to the browser).
// - Keeps a small in-memory TTL cache per warm serverless instance; routes also set
//   CDN Cache-Control so Vercel Edge caches responses for several hours.
// - Translates upstream errors into clear Korean messages for the UI.

import { NextResponse } from "next/server";

const BASE_URL = "https://www.genrank.com/api/v2";
const MEMORY_TTL_MS = 10 * 60 * 1000;
const UPSTREAM_TIMEOUT_MS = 9000;

const memoryCache = new Map();

export class GenRankError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = "GenRankError";
    this.code = options.code || "UPSTREAM_ERROR";
    this.httpStatus = options.httpStatus || 502;
    this.upstreamStatus = options.upstreamStatus ?? null;
    this.retryAfter = options.retryAfter ?? null;
  }

  get isFallbackEligible() {
    if (this.code === "NOT_CONFIGURED" || this.code === "GENRANK_AUTH") return false;
    if (this.upstreamStatus === 400 || this.upstreamStatus === 401 || this.upstreamStatus === 403 || this.upstreamStatus === 404) {
      return false;
    }
    return true; // 429, 5xx, timeout, network errors
  }

  toJSON() {
    return {
      error: this.message,
      code: this.code,
      upstreamStatus: this.upstreamStatus,
      retryAfter: this.retryAfter,
    };
  }
}

export function getApiKey() {
  const key = (process.env.GENRANK_API_KEY || "").trim();
  if (!key) {
    throw new GenRankError(
      "서버에 GenRank API 키가 설정되지 않았습니다. 환경변수 GENRANK_API_KEY를 등록해 주세요.",
      { code: "NOT_CONFIGURED", httpStatus: 503 }
    );
  }
  return key;
}

function encodePath(path) {
  return path
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
}

function normalizeParams(params) {
  const merged = { language: "ko", ...params };
  return Object.fromEntries(
    Object.entries(merged)
      .filter(([, value]) => value !== undefined && value !== null && value !== "")
      .sort(([a], [b]) => a.localeCompare(b))
  );
}

function cacheKey(path, params) {
  return `${path}?${new URLSearchParams(params).toString()}`;
}

function errorFromResponse(status, body, headers) {
  const code = body?.code || (status === 429 ? "RATE_LIMITED" : "UPSTREAM_ERROR");
  const retryAfter =
    Number(headers.get("retry-after") || body?.retry_after_seconds || 0) || null;

  let message;
  if (status === 429) {
    message =
      code === "QUOTA_EXCEEDED"
        ? "GenRank API의 오늘 호출 한도를 다 썼습니다. 한국 시간 자정이 지나면 다시 열립니다."
        : `GenRank API의 분당 호출 한도에 걸렸습니다. ${retryAfter ? `${retryAfter}초 뒤에 ` : "잠시 뒤 "}다시 시도해 주세요.`;
  } else if (status === 401) {
    message = "GenRank API 키 인증에 실패했습니다. 서버 환경변수 GENRANK_API_KEY를 확인해 주세요.";
  } else if (status === 403) {
    message = "이 GenRank API 키로는 요청한 경로를 부를 수 없습니다.";
  } else if (status === 404) {
    message = "GenRank API에서 요청한 자료를 찾지 못했습니다.";
  } else if (status === 503) {
    message = "GenRank API가 잠시 응답하지 않습니다. 잠시 뒤 다시 시도해 주세요.";
  } else {
    message = `GenRank API가 오류를 돌려줬습니다(HTTP ${status}). 잠시 뒤 다시 시도해 주세요.`;
  }

  return new GenRankError(message, {
    code: status === 401 || status === 403 ? "GENRANK_AUTH" : code,
    httpStatus: status === 429 ? 429 : 502,
    upstreamStatus: status,
    retryAfter,
  });
}

async function requestUpstream(path, params) {
  const apiKey = getApiKey();
  const query = new URLSearchParams(params).toString();
  const url = `${BASE_URL}${encodePath(path)}${query ? `?${query}` : ""}`;

  let response;
  try {
    response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        Accept: "application/json",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
    throw new GenRankError(
      timedOut
        ? "GenRank API 응답이 늦어 시간 안에 받지 못했습니다."
        : "GenRank API에 연결하지 못했습니다. 네트워크 상태를 확인해 주세요.",
      { code: timedOut ? "UPSTREAM_TIMEOUT" : "UPSTREAM_NETWORK", httpStatus: 504 }
    );
  }

  if (!response.ok) {
    let body = null;
    try {
      body = await response.json();
    } catch {
      // ignore non-JSON error bodies
    }
    throw errorFromResponse(response.status, body, response.headers);
  }

  const data = await response.json();
  return data;
}

/**
 * GET a GenRank API v2 route.
 * @returns {Promise<{ data: any, cache: "HIT" | "MISS" }>}
 */
export async function genrankGet(path, params = {}) {
  const normalized = normalizeParams(params);
  const key = cacheKey(path, normalized);
  const now = Date.now();
  const hit = memoryCache.get(key);
  if (hit && hit.expiresAt > now) {
    return { data: hit.data, cache: "HIT" };
  }

  const data = await requestUpstream(path, normalized);
  memoryCache.set(key, { data, expiresAt: now + MEMORY_TTL_MS });
  if (memoryCache.size > 200) {
    const oldest = memoryCache.keys().next().value;
    memoryCache.delete(oldest);
  }
  return { data, cache: "MISS" };
}

/** Fetch several routes in parallel and collect per-route failures. */
export async function genrankGetSettled(entries) {
  const settled = await Promise.allSettled(
    entries.map(({ path, params }) => genrankGet(path, params))
  );

  const results = {};
  const errors = {};
  let cache = "MISS";

  settled.forEach((outcome, index) => {
    const name = entries[index].name;
    if (outcome.status === "fulfilled") {
      results[name] = outcome.value.data;
      if (outcome.value.cache === "HIT") cache = "HIT";
    } else {
      errors[name] = outcome.reason;
    }
  });

  return { results, errors, cache };
}

/** Turn a thrown error into a JSON response for route handlers. */
export function toErrorResponse(error) {
  if (error instanceof GenRankError) {
    return NextResponse.json(error.toJSON(), {
      status: error.httpStatus,
      headers: { "Cache-Control": "no-store" },
    });
  }
  console.error("[api] unexpected error:", error);
  return NextResponse.json(
    { error: "서버에서 처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.", code: "INTERNAL_ERROR" },
    { status: 500, headers: { "Cache-Control": "no-store" } }
  );
}
