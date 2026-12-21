import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildAssociationNetwork,
  buildInsight,
  buildQuestionResult,
  buildRegional,
  buildRegionCatalog,
  eulReul,
  eunNeun,
  gwaWa,
} from "../lib/analyze.js";
import { CURATED_CATEGORIES, CURATED_REGIONS, MODEL_ORDER } from "../lib/config.js";
import { KOREA_MAP } from "../lib/korea-map.js";
import {
  HEAT_COLORS,
  getHeatMetric,
  heatLegend,
  heatLevel,
  heatScale,
} from "../lib/heatmap.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const seed = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "seed.json"), "utf-8"));

test("josa helpers handle Korean and English names", () => {
  assert.equal(eulReul("카카오뱅크"), "카카오뱅크를");
  assert.equal(eulReul("현대해상"), "현대해상을");
  assert.equal(eulReul("신한카드 Deep Oil"), "신한카드 Deep Oil을");
  assert.equal(eunNeun("Naver AI Briefing"), "Naver AI Briefing은");
  assert.equal(eunNeun("Claude Haiku 5.5"), "Claude Haiku 5.5는");
  assert.equal(gwaWa("토스뱅크"), "토스뱅크와");
  assert.equal(gwaWa("신한카드 Deep Oil"), "신한카드 Deep Oil과");
  assert.equal(gwaWa("투썸"), "투썸과");
});

test("seed covers every curated category with six AI models and a 2026-12-20 week", () => {
  assert.equal(Object.keys(seed.insights).length, CURATED_CATEGORIES.length);
  for (const curated of CURATED_CATEGORIES) {
    const insight = seed.insights[curated.key];
    assert.ok(insight, `insight exists for ${curated.key}`);
    assert.equal(insight.week.weekStart, "2026-12-20", curated.key);
    assert.equal(insight.week.methodologyVersion, "7.2", curated.key);
    assert.equal(insight.models.length, 6, curated.key);
    assert.deepEqual(
      insight.models.map((m) => m.modelId),
      MODEL_ORDER,
      `${curated.key} model order`
    );
    assert.equal(insight.matrix.modelPicks.length, 6, curated.key);
    assert.equal(insight.matrix.rows.length, 15, curated.key);
    assert.ok(insight.ranking.rows.length >= 10, curated.key);
    assert.ok(insight.report.lead.includes(insight.ranking.top.name), curated.key);
    assert.ok(insight.report.notes.length >= 3, curated.key);
    assert.equal(insight.source, "GenRank.com");
  }
});

test("AI panel analysis stays inside valid ranges and agrees with itself", () => {
  for (const insight of Object.values(seed.insights)) {
    const { agreement, matrix, ranking } = insight;
    assert.ok(agreement.agreeCount >= 0 && agreement.agreeCount <= 6);
    assert.equal(agreement.agreeCount + agreement.disagreeCount, 6);
    assert.ok(agreement.distinctTopCount >= 1);
    assert.equal(agreement.distinctTopNames.length, agreement.distinctTopCount);

    const recomputedAgree = matrix.modelPicks.filter((pick) =>
      pick.top.some((t) => t.name === ranking.top.name)
    ).length;
    assert.equal(recomputedAgree, agreement.agreeCount);

    for (const row of matrix.rows) {
      assert.equal(row.cells.length, 6);
      assert.ok(row.cells.every((cell) => cell.share >= 0 && cell.share <= 1));
      assert.ok(row.cells.every((cell) => cell.mentions <= cell.trials));
    }
  }
});

test("citation profiles only use GenRank source types and normalised mixes", () => {
  const allowed = new Set([
    "portal",
    "social",
    "community",
    "directory",
    "shopping",
    "media",
    "reference",
    "public",
    "other",
  ]);
  for (const insight of Object.values(seed.insights)) {
    for (const profile of insight.citations.modelProfiles) {
      for (const entry of profile.typeMix) {
        assert.ok(allowed.has(entry.type), entry.type);
      }
      if (profile.typeMix.length) {
        const sum = profile.typeMix.reduce((total, entry) => total + entry.shareOfType, 0);
        assert.ok(Math.abs(sum - 1) < 0.02, `type mix sums to ${sum}`);
      }
    }
  }
});

test("humanized report sentences contain no unresolved placeholders", () => {
  const texts = [];
  for (const insight of Object.values(seed.insights)) {
    texts.push(insight.report.lead, insight.report.caution);
    texts.push(...insight.report.notes.map((note) => note.text));
  }
  for (const question of Object.values(seed.questions)) {
    texts.push(question.note);
  }
  for (const regional of Object.values(seed.regional)) {
    for (const region of regional.regions) texts.push(region.note);
  }
  for (const text of texts) {
    assert.ok(text && text.length > 0);
    assert.ok(!/은\(는\)|을\(를\)|는는|undefined|NaN/.test(text), text);
  }
});

test("question results keep six AI models and a sorted 4-week union", () => {
  const slugs = Object.keys(seed.questions);
  assert.ok(slugs.length >= 18);
  for (const slug of slugs) {
    const result = seed.questions[slug];
    assert.equal(result.models.length, 6, slug);
    assert.equal(result.coverage.totalModels, 6, slug);
    for (let i = 1; i < result.unionEntities.length; i += 1) {
      assert.ok(
        result.unionEntities[i - 1].totalMentions >= result.unionEntities[i].totalMentions,
        slug
      );
    }
    for (const model of result.models) {
      if (model.topEntities.length) {
        assert.equal(model.firstPick.name, model.topEntities[0].name);
      }
    }
  }
});

test("regional summaries cover six curated regions for cafes and dental", () => {
  assert.deepEqual(Object.keys(seed.regional).sort(), ["places-cafes", "services-health-dental"]);
  for (const regional of Object.values(seed.regional)) {
    assert.equal(regional.available, true);
    assert.equal(regional.regions.length, 6);
    for (const item of regional.regions) {
      assert.equal(item.available, true);
      assert.equal(item.models.length, 6);
      assert.ok(item.coverage.distinctFirstPicks >= 1);
      assert.ok(item.coverage.modelsWithEntities <= 6);
    }
  }
});

test("buildInsight tolerates missing optional upstream parts", () => {
  const minimal = buildInsight({
    categoryKey: "test-category",
    curated: { key: "test-category", name: "테스트", tab: "테스트", regional: false },
    detail: null,
    rankings: {
      week_start: "2026-12-20",
      previous_week: "2026-12-13",
      methodology_version: "7.2",
      total: 1,
      meta: { api_version: "v2", generated_at: "2026-12-20T00:00:00Z" },
      rankings: [{ id: "a", slug: "a", name: "브랜드A", rank: 1, score: 10, previous_rank: 2 }],
    },
    history: null,
    questions: null,
    citations: null,
    matrix: {
      window: { from_week: "2026-11-29", to_week: "2026-12-20" },
      surfaces: [{ model_id: "openai/gpt-6-luna", name: "GPT-6 Luna", role: "scored", weight: 25 }],
      rows: [{ id: "a", slug: "a", name: "브랜드A", rank: 1, cells: [{ trials: 4, mentions: 2 }], total: { trials: 4, mentions: 2 } }],
    },
    graph: null,
    partial: ["history", "citations", "questions", "detail", "graph"],
  });
  assert.equal(minimal.ranking.top.name, "브랜드A");
  assert.equal(minimal.week.weeks4.length, 0);
  assert.ok(minimal.report.notes.some((note) => note.kind === "ranking"));
  assert.deepEqual(minimal.partial, ["history", "citations", "questions", "detail", "graph"]);
  assert.equal(minimal.regional.available, false);
});

test("buildQuestionResult and buildRegional keep their input counts", () => {
  const q = buildQuestionResult({
    question: { slug: "q-1", text: "질문", status: "active", categories: ["c"] },
    week_start: "2026-12-20",
    methodology_version: "7.2",
    models: [{ model_id: "openai/gpt-6-luna", name: "GPT-6 Luna", provider: "OpenAI", weight: 0.25 }],
    responses: [
      {
        model_id: "openai/gpt-6-luna",
        status: "ok",
        response_text: "브랜드A를 추천합니다.",
        entities: [{ id: "a", slug: "a", name: "브랜드A", rank: 1, role: "answer" }],
        citations: [{ url: "https://example.com", domain: "example.com", title: "예시", type: null }],
      },
    ],
    cells_4w: { from_week: "2026-11-29", to_week: "2026-12-20", cells: [] },
    entities: [{ id: "a", slug: "a", name: "브랜드A" }],
  });
  assert.equal(q.coverage.answeredCount, 1);
  assert.equal(q.models[0].firstPick.name, "브랜드A");
  assert.equal(q.models[0].topCitations[0].domain, "example.com");

  const regional = buildRegional({
    categoryKey: "places-cafes",
    curated: { name: "카페 및 베이커리", regional: true },
    regions: [{ slug: "busan", name: "부산광역시", shortName: "부산", level: "sido", regionId: "r1" }],
    resultsByRegion: { busan: null },
  });
  assert.equal(regional.available, false);
  assert.equal(regional.regions[0].available, false);
  assert.equal(regional.regions[0].heat, null);
  assert.equal(regional.catalog, null);
});

test("korea map geometry covers the six curated regions inside the viewBox", () => {
  assert.equal(KOREA_MAP.provinces.length, 17);
  assert.ok(KOREA_MAP.attribution.includes("Natural Earth"));
  for (const region of CURATED_REGIONS) {
    if (region.mapKind === "shape") {
      const province = KOREA_MAP.provinces.find((p) => p.id === region.mapId);
      assert.ok(province, `${region.slug} → ${region.mapId}`);
      assert.ok(province.d.startsWith("M") && province.d.endsWith("Z"));
      assert.equal(province.label.length, 2);
    } else {
      const point = KOREA_MAP.regionPoints[region.mapId];
      assert.ok(point && Number.isFinite(point.x) && Number.isFinite(point.y), region.slug);
      assert.ok(point.x > 0 && point.x < KOREA_MAP.width && point.y > 0 && point.y < KOREA_MAP.height);
    }
  }
  for (const province of KOREA_MAP.provinces) {
    const pairs = province.d.match(/-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?/g) || [];
    assert.ok(pairs.length >= 3, province.id);
    for (const pair of pairs) {
      const [x, y] = pair.split(",").map(Number);
      assert.ok(x >= 0 && x <= KOREA_MAP.width, `${province.id} x=${x}`);
      assert.ok(y >= 0 && y <= KOREA_MAP.height, `${province.id} y=${y}`);
    }
  }
});

test("regional heat metrics agree with the first picks and stay in range", () => {
  for (const [categoryKey, regional] of Object.entries(seed.regional)) {
    assert.ok(regional.catalog, `${categoryKey} catalog`);
    assert.equal(regional.catalog.total, 84);
    assert.equal(regional.catalog.sido, 17);
    assert.equal(regional.catalog.sigungu, 67);
    assert.ok(regional.catalog.published >= 70, `${categoryKey} published`);
    assert.equal(
      regional.catalog.publishedSido + regional.catalog.publishedSigungu,
      regional.catalog.published
    );
    for (const item of regional.regions) {
      const heat = item.heat;
      assert.ok(heat, `${categoryKey} ${item.region.slug}`);
      const withEntities = item.firstPicks.length;
      assert.equal(heat.agreement.modelsWithEntities, withEntities);
      const counts = new Map();
      for (const pick of item.firstPicks) counts.set(pick.name, (counts.get(pick.name) || 0) + 1);
      const maxCount = Math.max(...counts.values());
      assert.equal(heat.agreement.leaderModels, maxCount);
      assert.ok(Math.abs(heat.agreement.ratio - maxCount / withEntities) < 0.01);
      assert.equal(heat.agreement.branches, counts.size);
      if (maxCount < 2) assert.equal(heat.agreement.leaderName, null);
      assert.ok(heat.topBrand && heat.topBrand.mentions > 0);
      assert.ok(heat.topBrand.mentions <= heat.topBrand.trials);
      assert.equal(heat.topBrand.trials, 24);
      assert.ok(heat.totalMentions >= heat.topBrand.mentions);
      assert.ok(heat.distinctBrands >= 1);
      assert.ok(heat.window.fromWeek && heat.window.toWeek);
      for (let i = 1; i < heat.topBrands.length; i += 1) {
        assert.ok(heat.topBrands[i - 1].mentions >= heat.topBrands[i].mentions);
      }
    }
  }
});

test("heat scale splits a metric range into four labelled steps", () => {
  const scale = heatScale([15, 8, 11, 12, 6, 14]);
  assert.equal(scale.min, 6);
  assert.equal(scale.max, 15);
  assert.deepEqual(scale.cuts, [8, 11, 13]);
  assert.equal(heatLevel(6, scale), 0);
  assert.equal(heatLevel(8, scale), 1);
  assert.equal(heatLevel(11, scale), 2);
  assert.equal(heatLevel(15, scale), 3);
  assert.equal(heatLevel(null, scale), null);

  const metric = getHeatMetric("topMentions");
  const { steps } = heatLegend(metric, seed.regional["places-cafes"].regions);
  assert.equal(steps.length, 4);
  assert.deepEqual(steps.map((s) => s.label), ["6~7회", "8~10회", "11~12회", "13~15회"]);
  assert.equal(steps[0].color, HEAT_COLORS[0]);
  assert.equal(steps[3].color, HEAT_COLORS[3]);

  const agreeMetric = getHeatMetric("agreement");
  const agreeScale = heatScale(seed.regional["services-health-dental"].regions.map((r) => agreeMetric.value(r)));
  assert.equal(agreeScale.min, 17);
  assert.equal(agreeScale.max, 40);
  assert.equal(heatLevel(40, agreeScale), 3);

  // every value equal → one step, no division by zero
  const flat = heatScale([17, 17, 17]);
  assert.equal(flat.single, true);
  assert.equal(heatLevel(17, flat), 2);
  const flatLegend = heatLegend(agreeMetric, [{ heat: { agreement: { ratio: 1 } } }, { heat: { agreement: { ratio: 1 } } }]);
  assert.equal(flatLegend.steps.length, 1);

  const catalog = buildRegionCatalog(
    {
      regions: [
        { slug: "a", level: "sido", leaves: [{ key: "places-cafes", published: true }] },
        { slug: "b", level: "sigungu", leaves: [{ key: "places-cafes", published: false }] },
      ],
    },
    "places-cafes"
  );
  assert.deepEqual(catalog, {
    total: 2,
    sido: 1,
    sigungu: 1,
    published: 1,
    publishedSido: 1,
    publishedSigungu: 0,
  });
});

// ── 연관분석 네트워크 ─────────────────────────────────────────────────────────

test("association network turns matrix and citations into weighted AI↔brand / AI↔domain edges", () => {
  for (const [categoryKey, insight] of Object.entries(seed.insights)) {
    const network = buildAssociationNetwork(insight);
    assert.equal(network.models.length, 6, categoryKey);
    assert.deepEqual(
      network.models.map((m) => m.id),
      MODEL_ORDER,
      `${categoryKey} model order`
    );

    // AI ↔ 브랜드: 상위 8개 브랜드, 언급 비율(share)이 엣지 굵기
    assert.equal(network.brand.targets.length, 8, categoryKey);
    assert.deepEqual(
      network.brand.targets.map((t) => t.name),
      insight.matrix.rows.slice(0, 8).map((r) => r.name),
      `${categoryKey} brand order`
    );
    const brandTargetIds = new Set(network.brand.targets.map((t) => t.id));
    const expectedBrandEdges = insight.matrix.rows
      .slice(0, 8)
      .flatMap((row) => row.cells.filter((cell) => cell.mentions > 0));
    assert.equal(network.brand.edges.length, expectedBrandEdges.length, categoryKey);
    for (const edge of network.brand.edges) {
      assert.ok(MODEL_ORDER.includes(edge.source), edge.source);
      assert.ok(brandTargetIds.has(edge.target), edge.target);
      assert.ok(edge.share > 0 && edge.share <= 1, `${edge.id} share=${edge.share}`);
      assert.equal(edge.weight, edge.share);
      assert.ok(edge.mentions > 0 && edge.mentions <= edge.trials);
      assert.ok(Number.isInteger(edge.order) && edge.order >= 1);
    }

    // 각 AI의 1위 표시는 matrix.modelPicks의 최다 언급과 맞물린다(화면에 있으면 그 브랜드가 1위).
    for (const pick of insight.matrix.modelPicks) {
      const mine = network.brand.edges.filter((edge) => edge.source === pick.modelId);
      if (!mine.length) continue;
      const tops = mine.filter((edge) => edge.isTop).map((edge) => edge.targetName);
      const pickNames = pick.top.map((t) => t.name).filter((name) => topNamesIn(network, name));
      if (pickNames.length) {
        assert.deepEqual([...tops].sort(), [...pickNames].sort(), `${categoryKey} ${pick.name}`);
      } else {
        assert.ok(tops.length >= 1, `${categoryKey} ${pick.name} fallback top`);
      }
      assert.ok(tops.every((name) => mine.find((e) => e.targetName === name).order === 1));
    }

    // AI ↔ 인용 도메인: 인용 답변 수 상위 8곳, 답변 대비 인용 비율(share)이 엣지 굵기
    assert.ok(network.citation.available, categoryKey);
    assert.equal(network.citation.targets.length, 8, categoryKey);
    const responses = network.citation.targets.map((t) => t.responses);
    for (let i = 1; i < responses.length; i += 1) {
      assert.ok(responses[i - 1] >= responses[i], `${categoryKey} domain order`);
    }
    const domainIds = new Set(network.citation.targets.map((t) => t.id));
    let expectedDomainEdges = 0;
    for (const target of network.citation.targets) {
      assert.ok(target.type && target.label, target.id);
      expectedDomainEdges += target.byModel.length;
    }
    assert.equal(network.citation.edges.length, expectedDomainEdges, categoryKey);
    for (const edge of network.citation.edges) {
      assert.ok(MODEL_ORDER.includes(edge.source), edge.source);
      assert.ok(domainIds.has(edge.target), edge.target);
      assert.ok(edge.share > 0 && edge.share <= 1, `${edge.id} share=${edge.share}`);
      assert.ok(edge.responses > 0 && edge.responses <= edge.answers);
    }
    for (const model of network.models) {
      const mine = network.citation.edges.filter((edge) => edge.source === model.id);
      if (!mine.length) continue;
      const maxResponses = Math.max(...mine.map((edge) => edge.responses));
      const tops = mine.filter((edge) => edge.isTop);
      assert.ok(tops.length >= 1, `${categoryKey} ${model.name} citation top`);
      assert.ok(tops.every((edge) => edge.responses === maxResponses));
      assert.ok(tops.every((edge) => edge.order === 1));
    }
  }
});

function topNamesIn(network, name) {
  return network.brand.targets.some((target) => target.name === name);
}

test("association network respects limits and survives missing citations", () => {
  const insight = seed.insights["services-financial-banks"];
  const small = buildAssociationNetwork(insight, { brandLimit: 5, domainLimit: 3 });
  assert.equal(small.brand.targets.length, 5);
  assert.equal(small.citation.targets.length, 3);
  assert.ok(small.brand.edges.every((edge) => small.brand.targets.some((t) => t.id === edge.target)));
  assert.ok(small.citation.edges.every((edge) => small.citation.targets.some((t) => t.id === edge.target)));
  // 표시 범위가 좁아져도 각 AI의 1위는 화면 안에서 정해진다.
  for (const model of small.models) {
    const mine = small.brand.edges.filter((edge) => edge.source === model.id);
    if (mine.length) assert.ok(mine.some((edge) => edge.isTop), model.id);
  }

  const noCitations = buildAssociationNetwork({
    ...insight,
    citations: { weekStart: null, domains: [], typeTotals: [], modelProfiles: [] },
  });
  assert.equal(noCitations.citation.available, false);
  assert.equal(noCitations.citation.targets.length, 0);
  assert.equal(noCitations.citation.edges.length, 0);
  assert.ok(noCitations.brand.edges.length > 0);

  const emptyNetwork = buildAssociationNetwork({ models: [], matrix: { rows: [] }, citations: null });
  assert.equal(emptyNetwork.brand.targets.length, 0);
  assert.equal(emptyNetwork.brand.edges.length, 0);
  assert.equal(emptyNetwork.citation.available, false);
});
