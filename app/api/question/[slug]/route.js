import { NextResponse } from "next/server";
import {
  CACHE_SECONDS,
  CACHE_STALE_SECONDS,
  CURATED_REGIONS,
} from "@/lib/config.js";
import { genrankGet, GenRankError, toErrorResponse } from "@/lib/genrank.js";
import { buildQuestionResult } from "@/lib/analyze.js";
import { getSeed } from "@/lib/seed.js";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const SLUG_PATTERN = /^[a-zA-Z0-9_-]{2,120}$/;

export async function GET(request, { params }) {
  const { slug } = await params;
  if (!SLUG_PATTERN.test(slug)) {
    return NextResponse.json(
      { error: "질문 주소가 올바르지 않습니다.", code: "INVALID_SLUG" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const regionSlug = new URL(request.url).searchParams.get("region");
  let regionId = null;
  if (regionSlug) {
    const curatedRegion = CURATED_REGIONS.find((r) => r.slug === regionSlug);
    if (!curatedRegion) {
      return NextResponse.json(
        { error: "지원하지 않는 지역입니다.", code: "UNKNOWN_REGION" },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    try {
      const { data: regionsData } = await genrankGet("/regions", {});
      const meta = (regionsData.regions || []).find((r) => r.slug === regionSlug);
      if (!meta) throw new GenRankError("지역 정보를 찾지 못했습니다.", { code: "UNKNOWN_REGION", httpStatus: 400 });
      regionId = meta.id;
    } catch (error) {
      return toErrorResponse(error);
    }
  }

  let raw = null;
  let upstreamError = null;
  try {
    const { data } = await genrankGet(`/questions/${slug}/results`, regionId ? { region_id: regionId } : {});
    raw = data;
  } catch (error) {
    upstreamError = error;
  }

  if (!raw) {
    const seedQuestion = getSeed()?.questions?.[slug];
    const canFallback = !(upstreamError instanceof GenRankError) || upstreamError.isFallbackEligible;
    if (canFallback && seedQuestion) {
      return NextResponse.json(
        {
          ...seedQuestion,
          fallback: true,
          fallbackSnapshotDate: getSeed()?.meta?.snapshotDate || null,
          fallbackReason:
            upstreamError instanceof GenRankError
              ? upstreamError.toJSON()
              : { error: "GenRank API 응답을 받지 못했습니다.", code: "UPSTREAM_ERROR" },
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
    return toErrorResponse(upstreamError);
  }

  const payload = buildQuestionResult(raw);
  return NextResponse.json(payload, {
    headers: {
      "Cache-Control": `public, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=${CACHE_STALE_SECONDS}`,
      "X-Data-Source": "genrank-api-v2",
    },
  });
}
