import { NextResponse } from "next/server";
import {
  CACHE_SECONDS,
  CACHE_STALE_SECONDS,
  CURATED_BY_KEY,
} from "@/lib/config.js";
import { genrankGetSettled, GenRankError, toErrorResponse } from "@/lib/genrank.js";
import { buildInsight } from "@/lib/analyze.js";
import { getSeed } from "@/lib/seed.js";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Two calls are enough to render the core screen (weekly ranking + AI 6곳 matrix).
// History, citations, questions, detail, graph and regions are optional and are
// reported in `partial` if one of them fails (e.g. a burst hits the per-minute cap).
const REQUIRED_PARTS = ["rankings", "matrix"];

export async function GET(_request, { params }) {
  const { category: categoryKey } = await params;
  const curated = CURATED_BY_KEY[categoryKey];
  if (!curated) {
    return NextResponse.json(
      { error: "지원하지 않는 카테고리입니다.", code: "UNKNOWN_CATEGORY" },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  // Four or five upstream calls per category: the panel (matrix), weekly ranking,
  // 4-week history and citation profile, plus the question list. Put the essential
  // routes first so a burst on the per-minute cap still lands the core screen.
  const tasks = [
    { name: "rankings", path: `/categories/${categoryKey}/rankings`, params: { limit: 50 } },
    { name: "matrix", path: `/categories/${categoryKey}/matrix`, params: { limit: 15 } },
    { name: "history", path: `/categories/${categoryKey}/history`, params: { weeks: 8, top: 15 } },
    { name: "citations", path: `/categories/${categoryKey}/citations`, params: { limit: 20, urls: 3 } },
    { name: "questions", path: `/categories/${categoryKey}/questions`, params: { limit: 100 } },
  ];
  if (curated.regional) {
    tasks.push({ name: "regions", path: "/regions", params: {} });
  }

  const { results, errors, cache } = await genrankGetSettled(tasks);
  const missingRequired = REQUIRED_PARTS.filter((name) => !results[name]);

  if (missingRequired.length) {
    const firstError = missingRequired.map((name) => errors[name]).find(Boolean);
    const canFallback = !(firstError instanceof GenRankError) || firstError.isFallbackEligible;
    const seedInsight = getSeed()?.insights?.[categoryKey];
    if (canFallback && seedInsight) {
      const fallbackReason =
        firstError instanceof GenRankError
          ? firstError.toJSON()
          : { error: "GenRank API 응답을 받지 못했습니다.", code: "UPSTREAM_ERROR" };
      return NextResponse.json(
        {
          ...seedInsight,
          fallback: true,
          fallbackSnapshotDate: getSeed()?.meta?.snapshotDate || null,
          fallbackReason,
          partial: [],
        },
        {
          headers: {
            "Cache-Control": "no-store",
            "X-Data-Source": "bundled-snapshot",
            "X-GenRank-Fallback": "1",
          },
        }
      );
    }
    return toErrorResponse(
      firstError instanceof GenRankError
        ? firstError
        : new GenRankError("GenRank API 응답을 받지 못했습니다.", { code: "UPSTREAM_ERROR" })
    );
  }

  const partial = Object.keys(errors);
  const payload = buildInsight({
    categoryKey,
    curated,
    detail: null,
    rankings: results.rankings,
    history: results.history || null,
    questions: results.questions || null,
    citations: results.citations || null,
    matrix: results.matrix,
    regionsMeta: results.regions || null,
    partial,
  });

  const weekStart = payload.week.weekStart || "unknown";
  const hasPartial = partial.length > 0;
  return NextResponse.json(payload, {
    headers: {
      // A partial result (an optional upstream part failed) must not stay in the CDN for
      // hours: leave it uncached so the next request can pick up the missing part.
      "Cache-Control": hasPartial
        ? "no-store"
        : `public, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=${CACHE_STALE_SECONDS}`,
      "X-Data-Source": "genrank-api-v2",
      "X-Cache": cache,
      "X-GenRank-Week": weekStart,
      "X-GenRank-Partial": hasPartial ? "1" : "0",
    },
  });
}
