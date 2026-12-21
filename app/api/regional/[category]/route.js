import { NextResponse } from "next/server";
import {
  CACHE_SECONDS,
  CACHE_STALE_SECONDS,
  CURATED_BY_KEY,
  CURATED_REGIONS,
} from "@/lib/config.js";
import { genrankGet, genrankGetSettled, GenRankError, toErrorResponse } from "@/lib/genrank.js";
import { buildRegional, buildRegionCatalog } from "@/lib/analyze.js";
import { getSeed } from "@/lib/seed.js";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(_request, { params }) {
  const { category: categoryKey } = await params;
  const curated = CURATED_BY_KEY[categoryKey];
  if (!curated) {
    return NextResponse.json(
      { error: "지원하지 않는 카테고리입니다.", code: "UNKNOWN_CATEGORY" },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (!curated.regional) {
    return NextResponse.json(
      {
        categoryKey,
        categoryName: curated.name,
        available: false,
        regions: [],
        note: "이 카테고리는 전국 단위 질문만 측정합니다. 지역별 질문은 카페·베이커리와 치과에서 제공됩니다.",
      },
      {
        headers: {
          "Cache-Control": `public, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=${CACHE_STALE_SECONDS}`,
          "X-Data-Source": "genrank-api-v2",
        },
      }
    );
  }

  const seedRegional = getSeed()?.regional?.[categoryKey] || null;

  let questionsMeta = null;
  let regionsError = null;
  try {
    const { data } = await genrankGet("/regions", {});
    questionsMeta = data;
  } catch (error) {
    regionsError = error;
  }

  if (!questionsMeta) {
    const canFallback =
      !(regionsError instanceof GenRankError) || regionsError.isFallbackEligible;
    if (canFallback && seedRegional) {
      return NextResponse.json(
        {
          ...seedRegional,
          fallback: true,
          fallbackSnapshotDate: getSeed()?.meta?.snapshotDate || null,
          fallbackReason:
            regionsError instanceof GenRankError
              ? regionsError.toJSON()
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
    return toErrorResponse(regionsError);
  }

  const regions = CURATED_REGIONS.map((curatedRegion) => {
    const meta = (questionsMeta.regions || []).find((r) => r.slug === curatedRegion.slug);
    if (!meta) return null;
    const leaf = (meta.leaves || []).find((l) => l.key === categoryKey && l.published);
    if (!leaf) return null;
    return {
      ...curatedRegion,
      name: meta.name_ko || curatedRegion.name,
      regionId: meta.id,
      weeksMeasured: leaf.weeks_measured ?? null,
    };
  }).filter(Boolean);

  if (!regions.length) {
    return NextResponse.json(
      {
        categoryKey,
        categoryName: curated.name,
        available: false,
        regions: [],
        note: "이 카테고리의 지역별 질문은 아직 공개된 지역이 없습니다.",
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const settled = await genrankGetSettled(
    regions.map((region) => ({
      name: region.slug,
      path: `/questions/${categoryKey}--${region.slug}/results`,
      params: { region_id: region.regionId },
    }))
  );

  const resultsByRegion = {};
  for (const region of regions) {
    if (settled.results[region.slug]) resultsByRegion[region.slug] = settled.results[region.slug];
  }

  const failedKeys = Object.keys(settled.errors);
  if (failedKeys.length === regions.length) {
    const firstError = settled.errors[failedKeys[0]];
    const canFallback = !(firstError instanceof GenRankError) || firstError.isFallbackEligible;
    if (canFallback && seedRegional) {
      return NextResponse.json(
        {
          ...seedRegional,
          fallback: true,
          fallbackSnapshotDate: getSeed()?.meta?.snapshotDate || null,
          fallbackReason:
            firstError instanceof GenRankError
              ? firstError.toJSON()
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
    return toErrorResponse(firstError);
  }

  const payload = buildRegional({
    categoryKey,
    curated,
    regions,
    resultsByRegion,
    catalog: buildRegionCatalog(questionsMeta, categoryKey),
  });
  payload.partial = failedKeys;

  const hasPartial = failedKeys.length > 0;
  return NextResponse.json(payload, {
    headers: {
      // Only a complete 6-region answer is cached at the edge. A partial one stays
      // uncached so the next request retries the missing region.
      "Cache-Control": hasPartial
        ? "no-store"
        : `public, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=${CACHE_STALE_SECONDS}`,
      "X-Data-Source": "genrank-api-v2",
      "X-Cache": settled.cache,
      "X-GenRank-Partial": hasPartial ? "1" : "0",
    },
  });
}
