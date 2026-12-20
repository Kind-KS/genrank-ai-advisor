import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildInsight,
  buildQuestionResult,
  buildRegional,
  eulReul,
  eunNeun,
  gwaWa,
} from "../lib/analyze.js";
import { CURATED_CATEGORIES, MODEL_ORDER } from "../lib/config.js";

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
});
