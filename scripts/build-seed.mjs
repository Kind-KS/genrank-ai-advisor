#!/usr/bin/env node
// Build the small bundled fallback snapshot (data/seed.json) from a dated raw
// GenRank API v2 snapshot. The raw snapshot itself is kept in a separate private
// backup repository; only this trimmed, derived cache belongs in the public repo.
//
// Usage:
//   node scripts/build-seed.mjs --raw ../genrank-raw-backup/raw/2026-12-21

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CURATED_CATEGORIES,
  CURATED_REGIONS,
} from "../lib/config.js";
import {
  buildInsight,
  buildQuestionResult,
  buildRegional,
  buildRegionCatalog,
} from "../lib/analyze.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "..");

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i].startsWith("--")) {
      const key = argv[i].slice(2);
      args[key] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : "true";
    }
  }
  return args;
}

function readData(rawDir, relPath) {
  const full = path.join(rawDir, relPath);
  const parsed = JSON.parse(fs.readFileSync(full, "utf-8"));
  return parsed.data ?? parsed;
}

const args = parseArgs(process.argv.slice(2));
const rawDir = path.resolve(repoRoot, args.raw || process.env.GENRANK_RAW_DIR || "../genrank-raw-backup/raw/2026-12-21");
const snapshotDate = args.date || path.basename(rawDir);
const outPath = path.resolve(repoRoot, args.out || "data/seed.json");

if (!fs.existsSync(rawDir)) {
  console.error(`raw snapshot directory not found: ${rawDir}`);
  process.exit(1);
}

const modelsMeta = readData(rawDir, "models_ko.json");
const regionsMeta = readData(rawDir, "regions_ko.json");

const insights = {};
const questions = {};
const regional = {};
let measurementWeek = null;

for (const cat of CURATED_CATEGORIES) {
  const base = path.join("categories", cat.key);
  const detail = readData(rawDir, path.join(base, "detail.json"));
  const rankings = readData(rawDir, path.join(base, "rankings.json"));
  const history = readData(rawDir, path.join(base, "history.json"));
  const catQuestions = readData(rawDir, path.join(base, "questions.json"));
  const citations = readData(rawDir, path.join(base, "citations.json"));
  const matrix = readData(rawDir, path.join(base, "matrix.json"));
  measurementWeek = measurementWeek || rankings.week_start;

  insights[cat.key] = buildInsight({
    categoryKey: cat.key,
    curated: cat,
    detail,
    rankings,
    history,
    questions: catQuestions,
    citations,
    matrix,
    regionsMeta: cat.regional ? regionsMeta : null,
    modelsMeta,
    partial: [],
  });

  for (const question of insights[cat.key].questions.slice(0, 3)) {
    const qPath = path.join("questions", question.slug, "results.json");
    if (!fs.existsSync(path.join(rawDir, qPath))) continue;
    const rawQuestion = readData(rawDir, qPath);
    questions[question.slug] = buildQuestionResult(rawQuestion, { modelsMeta });
  }

  if (cat.regional) {
    const bySlug = new Map((regionsMeta.regions || []).map((r) => [r.slug, r]));
    const regions = CURATED_REGIONS.map((curatedRegion) => {
      const meta = bySlug.get(curatedRegion.slug);
      if (!meta) return null;
      const leaf = (meta.leaves || []).find((l) => l.key === cat.key && l.published);
      if (!leaf) return null;
      return {
        ...curatedRegion,
        name: meta.name_ko || curatedRegion.name,
        regionId: meta.id,
        weeksMeasured: leaf.weeks_measured ?? null,
      };
    }).filter(Boolean);

    const resultsByRegion = {};
    for (const region of regions) {
      const rel = path.join("questions", `${cat.key}--${region.slug}`, `results_${region.slug}.json`);
      if (fs.existsSync(path.join(rawDir, rel))) {
        resultsByRegion[region.slug] = readData(rawDir, rel);
      }
    }
    regional[cat.key] = buildRegional({
      categoryKey: cat.key,
      curated: cat,
      regions,
      resultsByRegion,
      catalog: buildRegionCatalog(regionsMeta, cat.key),
    });
  }
}

const seed = {
  meta: {
    snapshotDate,
    measurementWeek,
    source: "GenRank.com",
    attribution: "출처: GenRank.com",
    note: "API 오류 시에만 쓰는 소량 파생 캐시입니다. 6개 큐레이션 카테고리와 상위 질문·지역만 담았습니다.",
  },
  insights,
  questions,
  regional,
};

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(seed), "utf-8");
const bytes = fs.statSync(outPath).size;
console.log(
  `wrote ${path.relative(repoRoot, outPath)} — ${(bytes / 1024).toFixed(1)} KB · ` +
    `${Object.keys(insights).length} insights, ${Object.keys(questions).length} questions, ` +
    `${Object.keys(regional).length} regional sets`
);
