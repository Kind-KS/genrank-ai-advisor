// Pure analysis helpers: turn raw GenRank API v2 responses into the judgment
// data the 화면 shows (AI별 추천 차이, 인용 출처 성향, 4주 순위 변동, 지역 차이).
// No network calls here so the logic can be unit tested with `npm test`.

import {
  CURATED_REGIONS,
  INTENT_LABELS,
  MODEL_ORDER,
  MODEL_PROVIDERS,
  MODEL_SHORT_LABELS,
  SOURCE_TYPE_LABELS,
  GENRANK_URL,
} from "./config.js";

const CATEGORY_PAGE_PREFIX = `${GENRANK_URL}/ko-kr/e/`;

// ── small formatting helpers ────────────────────────────────────────────────

export function round1(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return null;
  return Math.round(Number(value) * 10) / 10;
}

export function share(part, total) {
  if (!total) return 0;
  return Math.round((part / total) * 1000) / 1000;
}

function hasBatchim(word) {
  const text = String(word || "").trim();
  if (!text) return false;
  const last = text[text.length - 1];
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  // English brand/model names: treat a final consonant letter as 받침.
  if (/[a-zA-Z]$/.test(last)) return !/[aeiouyAEIOUY]$/.test(last);
  if (/[0-9]$/.test(last)) return false;
  return false;
}

export function eulReul(word) {
  return `${word}${hasBatchim(word) ? "을" : "를"}`;
}

export function eunNeun(word) {
  return `${word}${hasBatchim(word) ? "은" : "는"}`;
}

export function gwaWa(word) {
  return `${word}${hasBatchim(word) ? "과" : "와"}`;
}

export function modelOrderIndex(modelId) {
  const idx = MODEL_ORDER.indexOf(modelId);
  return idx === -1 ? 99 : idx;
}

function normalizeModelList(surfaces = [], modelsMeta = null) {
  const metaById = new Map((modelsMeta?.models || []).map((m) => [m.model_id, m]));
  const byId = new Map();
  for (const surface of surfaces) {
    const meta = metaById.get(surface.model_id);
    byId.set(surface.model_id, {
      modelId: surface.model_id,
      name: surface.name || meta?.name || MODEL_SHORT_LABELS[surface.model_id] || surface.model_id,
      provider: meta?.provider || MODEL_PROVIDERS[surface.model_id] || null,
      weight: surface.weight ?? (meta ? Math.round(meta.weight * 100) : null),
      role: surface.role || "scored",
      collection: meta?.collection || null,
    });
  }
  for (const modelId of MODEL_ORDER) {
    if (!byId.has(modelId)) {
      const meta = metaById.get(modelId);
      byId.set(modelId, {
        modelId,
        name: MODEL_SHORT_LABELS[modelId] || meta?.name || modelId,
        provider: meta?.provider || MODEL_PROVIDERS[modelId] || null,
        weight: meta ? Math.round(meta.weight * 100) : null,
        role: "scored",
        collection: meta?.collection || null,
      });
    }
  }
  return [...byId.values()].sort((a, b) => modelOrderIndex(a.modelId) - modelOrderIndex(b.modelId));
}

function entityUrl(slug) {
  return slug ? `${CATEGORY_PAGE_PREFIX}${encodeURIComponent(slug)}` : null;
}

// ── buildInsight ────────────────────────────────────────────────────────────

/**
 * Build the category "판독" payload from raw API data.
 * Raw inputs are the `data` field of each GenRank response.
 */
export function buildInsight({
  categoryKey,
  curated,
  detail = null,
  rankings,
  history,
  questions,
  citations,
  matrix,
  regionsMeta = null,
  modelsMeta = null,
  partial = [],
}) {
  const cat = { ...(rankings?.category || {}), ...(detail?.category || {}) };
  const models = normalizeModelList(matrix?.surfaces || [], modelsMeta);
  const surfaceIndex = new Map(models.map((m, idx) => [m.modelId, idx]));

  // ── 1. Weekly ranking + 4-week history ──────────────────────────────────
  const histWeeksAll = (history?.weeks || []).map((w) => w.week_start);
  const weeks4 = histWeeksAll.slice(-4);
  const pointsByEntity = new Map();
  for (const point of history?.points || []) {
    if (!weeks4.includes(point.week_start)) continue;
    let entry = pointsByEntity.get(point.entity_id);
    if (!entry) {
      entry = {};
      pointsByEntity.set(point.entity_id, entry);
    }
    entry[point.week_start] = point.rank;
  }
  const historyEntityById = new Map((history?.entities || []).map((e) => [e.id, e]));

  const rankingRowsAll = rankings?.rankings || [];
  const rankingById = new Map(rankingRowsAll.map((r) => [r.id, r]));

  const rankingRows = rankingRowsAll.slice(0, 15).map((row) => {
    const pointMap = pointsByEntity.get(row.id) || {};
    const points = weeks4.map((week) => (pointMap[week] ?? null));
    const first = points[0];
    const last = points[points.length - 1];
    const fourWeekDelta = first != null && last != null ? first - last : null;
    const weekDelta = row.previous_rank != null ? row.previous_rank - row.rank : null;
    return {
      rank: row.rank,
      id: row.id,
      slug: row.slug,
      name: row.name,
      score: round1(row.score),
      previousRank: row.previous_rank ?? null,
      weekDelta,
      fourWeekDelta,
      points,
      entityUrl: entityUrl(row.slug),
    };
  });

  // Movers over the 4-week window (history returns the top 15 of each kept edition).
  const moverRows = [];
  for (const [entityId, pointMap] of pointsByEntity.entries()) {
    const first = pointMap[weeks4[0]];
    const last = pointMap[weeks4[weeks4.length - 1]];
    if (first == null || last == null || first === last) continue;
    const entity = historyEntityById.get(entityId) || rankingById.get(entityId);
    if (!entity) continue;
    moverRows.push({
      id: entityId,
      slug: entity.slug || null,
      name: entity.name,
      fromRank: first,
      toRank: last,
      delta: first - last, // positive = moved up
      entityUrl: entityUrl(entity.slug),
    });
  }
  moverRows.sort((a, b) => b.delta - a.delta);
  const risers = moverRows.filter((m) => m.delta > 0).slice(0, 3);
  const fallers = moverRows
    .filter((m) => m.delta < 0)
    .sort((a, b) => a.delta - b.delta)
    .slice(0, 3);

  // ── 2. AI 6곳 panel: per-model mention share (matrix, 4-week window) ────
  const matrixRows = (matrix?.rows || []).slice(0, 15).map((row) => {
    const cells = models.map((model, idx) => {
      const rawCell = row.cells?.[idx] || row.cells?.[surfaceIndex.get(model.modelId)] || {};
      const trials = rawCell.trials ?? 0;
      const mentions = rawCell.mentions ?? 0;
      return {
        modelId: model.modelId,
        trials,
        mentions,
        share: share(mentions, trials),
      };
    });
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      rank: row.rank,
      cells,
      total: row.total || null,
      maxShare: cells.reduce((max, c) => Math.max(max, c.share), 0),
      entityUrl: entityUrl(row.slug),
    };
  });

  const modelPicks = models.map((model, idx) => {
    let maxMentions = 0;
    for (const row of matrixRows) {
      const cell = row.cells[idx];
      if (cell && cell.mentions > maxMentions) maxMentions = cell.mentions;
    }
    const top = matrixRows
      .filter((row) => (row.cells[idx]?.mentions ?? 0) === maxMentions && maxMentions > 0)
      .map((row) => ({
        id: row.id,
        slug: row.slug,
        name: row.name,
        rank: row.rank,
        mentions: row.cells[idx].mentions,
        trials: row.cells[idx].trials,
        share: row.cells[idx].share,
      }));
    const secondMentions = Math.max(
      0,
      ...matrixRows
        .map((row) => row.cells[idx]?.mentions ?? 0)
        .filter((mentions) => mentions < maxMentions)
    );
    const second = secondMentions
      ? matrixRows
          .filter((row) => (row.cells[idx]?.mentions ?? 0) === secondMentions)
          .slice(0, 2)
          .map((row) => ({
            name: row.name,
            mentions: row.cells[idx].mentions,
            trials: row.cells[idx].trials,
            share: row.cells[idx].share,
          }))
      : [];
    return {
      modelId: model.modelId,
      name: model.name,
      provider: model.provider,
      weight: model.weight,
      top,
      tied: top.length > 1,
      second,
      maxMentions,
    };
  });

  const rankingTop = rankingRowsAll[0] || null;
  const topName = rankingTop?.name || null;
  const agreeCount = topName
    ? modelPicks.filter((pick) => pick.top.some((t) => t.name === topName)).length
    : 0;
  const distinctTopNames = [];
  for (const pick of modelPicks) {
    for (const t of pick.top) {
      if (!distinctTopNames.includes(t.name)) distinctTopNames.push(t.name);
    }
  }
  const secondPlace = rankingRowsAll[1] || null;
  const scoreMargin =
    rankingTop && secondPlace ? round1(rankingTop.score - secondPlace.score) : null;

  const agreement = {
    modelCount: models.length,
    agreeCount,
    disagreeCount: models.length - agreeCount,
    distinctTopNames,
    distinctTopCount: distinctTopNames.length,
    scoreMargin,
  };

  // ── 3. Citations: source-type mix and top domains per AI ────────────────
  const answersByModel = new Map(
    (citations?.answers || []).map((a) => [a.model_id, a])
  );

  const citationTypeTotals = (citations?.types || []).map((typeRow) => {
    const modelsList = (typeRow.by_model || []).map((m) => ({
      modelId: m.model_id,
      responses: m.responses ?? 0,
      questions: m.questions ?? 0,
      answers: m.answers ?? 0,
    }));
    return {
      type: typeRow.type,
      label: SOURCE_TYPE_LABELS[typeRow.type] || typeRow.type,
      totalResponses: modelsList.reduce((sum, m) => sum + m.responses, 0),
      byModel: modelsList,
    };
  });
  const citationTypeTotalSum = citationTypeTotals.reduce(
    (sum, t) => sum + t.totalResponses,
    0
  );

  const citationDomains = (citations?.domains || []).slice(0, 12).map((domainRow) => {
    return {
      domain: domainRow.domain,
      type: domainRow.type,
      label: SOURCE_TYPE_LABELS[domainRow.type] || domainRow.type,
      responses: domainRow.responses ?? 0,
      questions: domainRow.questions ?? 0,
      models: domainRow.models ?? 0,
      byModel: (domainRow.by_model || []).map((m) => ({
        modelId: m.model_id,
        responses: m.responses ?? 0,
        questions: m.questions ?? 0,
        answers: m.answers ?? 0,
        shareOfAnswers: share(m.responses ?? 0, m.answers ?? 0),
      })),
      urls: (domainRow.urls || []).slice(0, 3).map((u) => ({
        url: u.url,
        title: u.title,
        responses: u.responses ?? 0,
      })),
    };
  });

  const modelCitationProfiles = models.map((model) => {
    const answerStat = answersByModel.get(model.modelId) || {
      asked: 0,
      answers: 0,
      cited_answers: 0,
    };

    const typeRows = citationTypeTotals
      .map((typeRow) => {
        const entry = typeRow.byModel.find((m) => m.modelId === model.modelId);
        return entry
          ? { type: typeRow.type, label: typeRow.label, responses: entry.responses }
          : { type: typeRow.type, label: typeRow.label, responses: 0 };
      })
      .filter((entry) => entry.responses > 0);
    const typeSum = typeRows.reduce((sum, entry) => sum + entry.responses, 0);
    const typeMix = typeRows
      .map((entry) => ({
        ...entry,
        shareOfType: share(entry.responses, typeSum),
        shareOfAnswers: share(entry.responses, answerStat.answers ?? 0),
      }))
      .sort((a, b) => b.responses - a.responses);

    const domains = citationDomains
      .map((domainRow) => {
        const entry = domainRow.byModel.find((m) => m.modelId === model.modelId);
        if (!entry || !entry.responses) return null;
        return {
          domain: domainRow.domain,
          type: domainRow.type,
          label: domainRow.label,
          responses: entry.responses,
          shareOfAnswers: entry.shareOfAnswers,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.responses - a.responses)
      .slice(0, 4);

    return {
      modelId: model.modelId,
      name: model.name,
      asked: answerStat.asked ?? 0,
      answers: answerStat.answers ?? 0,
      citedAnswers: answerStat.cited_answers ?? 0,
      citedRate: share(answerStat.cited_answers ?? 0, answerStat.answers ?? 0),
      topType: typeMix[0] || null,
      typeMix,
      topDomains: domains,
    };
  });

  // ── 4. Questions + regional availability ────────────────────────────────
  const activeQuestions = (questions?.questions || [])
    .filter((q) => q.status === "active")
    .sort(
      (a, b) =>
        ((b.rank?.score ?? 0) - (a.rank?.score ?? 0)) ||
        String(a.slug).localeCompare(String(b.slug))
    )
    .slice(0, 4)
    .map((q) => ({
      slug: q.slug,
      text: q.text,
      intent: q.intent || null,
      intentLabel: INTENT_LABELS[q.intent] || null,
      priorityScore: q.rank?.score ?? null,
    }));

  const regionalCurated = Boolean(curated?.regional);
  let regionalRegions = [];
  if (regionalCurated && regionsMeta?.regions) {
    const bySlug = new Map(regionsMeta.regions.map((r) => [r.slug, r]));
    regionalRegions = CURATED_REGIONS.map((curatedRegion) => {
      const meta = bySlug.get(curatedRegion.slug);
      if (!meta) return null;
      const leaf = (meta.leaves || []).find((l) => l.key === categoryKey);
      if (!leaf) return null;
      return {
        ...curatedRegion,
        regionId: meta.id,
        name: meta.name_ko || curatedRegion.name,
        questionSlug: `${categoryKey}--${curatedRegion.slug}`,
        weeksMeasured: leaf.weeks_measured ?? null,
        published: Boolean(leaf.published),
      };
    }).filter(Boolean);
  }

  // ── 5. Human-readable report (K1–K10 humanized Korean, -합니다 tone) ────
  const weekStart = rankings?.week_start || null;
  const previousWeek = rankings?.previous_week || null;
  const methodologyVersion = rankings?.methodology_version || null;
  const matrixWindow = matrix?.window || null;

  const report = {
    lead: buildLead({ topName, agreeCount, modelCount: models.length, distinctTopCount: distinctTopNames.length }),
    notes: [],
    caution:
      "GenRank.com 순위는 AI 6곳의 답변에서 브랜드가 불린 횟수를 바탕으로 한 지표입니다. 제품의 품질이나 실제 판매 순위가 아닙니다.",
  };

  if (rankingTop) {
    const prev = rankingTop.previous_rank;
    const rank = rankingTop.rank;
    let moveText;
    if (prev == null) {
      moveText = "지난주 순위에 없던 곳이 이번 주 새로 들어왔습니다.";
    } else if (prev === rank) {
      moveText = `지난주와 같은 ${rank}위입니다.`;
    } else if (prev > rank) {
      moveText = `지난주 ${prev}위에서 ${prev - rank}계단 올랐습니다.`;
    } else {
      moveText = `지난주 ${prev}위에서 ${rank - prev}계단 내렸습니다.`;
    }
    const marginText =
      secondPlace && scoreMargin !== null
        ? `2위 ${gwaWa(secondPlace.name)} 점수 차이는 ${scoreMargin}점${scoreMargin <= 10 ? "으로 좁습니다" : "입니다"}.`
        : "";
    const weekLabel = weekStart ? `${weekStart} 주(한국 시간 일요일 시작)` : "이번 주";
    report.notes.push({
      kind: "ranking",
      text: `${weekLabel} ${cat.name_ko || curated?.name || ""} 순위 1위는 ${topName}입니다. ${moveText} ${marginText}`.replace(/\s+/g, " ").trim(),
    });
  }

  if (modelPicks.length && matrixWindow) {
    const picksWithData = modelPicks.filter((pick) => pick.top.length > 0);
    const agreeing = picksWithData.filter((pick) => pick.top.some((t) => t.name === topName));
    const disagreeing = picksWithData.filter((pick) => !pick.top.some((t) => t.name === topName));
    const windowText = `${matrixWindow.from_week}~${matrixWindow.to_week}`;
    let sentence = `최근 4주(${windowText}) 답변에서 ${models.length}개 AI 중 ${agreeCount}곳이 ${eulReul(topName)} 가장 자주 언급했습니다.`;
    if (disagreeing.length) {
      const parts = disagreeing.map((pick) => {
        if (pick.top.length === 1) {
          const top = pick.top[0];
          return `${pick.name} → ${top.name}(${top.mentions}/${top.trials})`;
        }
        const names = pick.top.slice(0, 3).map((t) => t.name).join("·");
        const more = pick.top.length > 3 ? ` 등 ${pick.top.length}곳` : "";
        return `${pick.name} → ${names}${more}(각 ${pick.top[0].mentions}/${pick.top[0].trials})`;
      });
      sentence += ` 다른 곳을 가장 자주 부른 AI는 ${parts.join(", ")}입니다.`;
    } else {
      sentence += ` ${models.length}곳 모두 같은 곳을 가장 자주 언급했습니다.`;
    }
    if (agreeing.some((pick) => pick.tied)) {
      sentence += ` ${models.length}곳 중 ${agreeing.filter((p) => p.tied).length}곳은 공동 최다 언급을 꼽았습니다.`;
    }
    report.notes.push({ kind: "ai", text: sentence });
  }

  if (modelCitationProfiles.length) {
    const withAnswers = modelCitationProfiles.filter((p) => p.answers > 0 && p.topDomains.length);
    if (withAnswers.length) {
      const mostSkewed = [...withAnswers].sort(
        (a, b) => (b.topDomains[0]?.shareOfAnswers ?? 0) - (a.topDomains[0]?.shareOfAnswers ?? 0)
      )[0];
      const topDomain = mostSkewed.topDomains[0];
      const nonPortal = withAnswers.find(
        (p) => p.topDomains[0]?.type !== "portal" && p.modelId !== mostSkewed.modelId
      );

      const typeSummary = [...citationTypeTotals]
        .filter((t) => t.totalResponses > 0)
        .sort((a, b) => b.totalResponses - a.totalResponses)
        .slice(0, 3)
        .map((t) => `${t.label} ${Math.round((t.totalResponses / citationTypeTotalSum) * 100)}%`);

      let sourceSentence = "";
      if (typeSummary.length) {
        sourceSentence = `이번 주 인용에서 큰 출처 유형은 ${typeSummary.join(", ")} 순입니다. `;
      }
      sourceSentence += `${eunNeun(mostSkewed.name)} 답변 ${mostSkewed.answers}건 중 ${topDomain.responses}건에서 ${eulReul(topDomain.domain)} 인용했습니다.`;
      if (nonPortal) {
        const d = nonPortal.topDomains[0];
        sourceSentence += ` ${nonPortal.name}의 가장 많은 인용 도메인은 ${d.domain}(${d.label})입니다.`;
      }
      report.notes.push({ kind: "source", text: sourceSentence });
    }
  }

  if (weeks4.length) {
    const parts = [];
    if (risers.length) {
      const r = risers[0];
      parts.push(`가장 많이 오른 곳은 ${r.name}(${r.fromRank}위→${r.toRank}위, ${r.delta}계단 상승)`);
    }
    if (fallers.length) {
      const f = fallers[0];
      parts.push(`가장 많이 내린 곳은 ${f.name}(${f.fromRank}위→${f.toRank}위, ${Math.abs(f.delta)}계단 하락)`);
    }
    if (parts.length) {
      report.notes.push({
        kind: "trend",
        text: `${weeks4[0]}~${weeks4[weeks4.length - 1]} 순위 흐름에서 ${parts.join(", ")}입니다.`,
      });
    }
  }

  if (regionalCurated) {
    report.notes.push({
      kind: "regional",
      text: regionalRegions.length
        ? `${cat.name_ko || curated?.name || "이 카테고리"}는 지역별 질문도 측정합니다. ${regionalRegions.map((r) => r.shortName).join("·")} 중 한 곳을 고르면 그 지역에서 AI 6곳이 꼽은 곳을 따로 볼 수 있습니다.`
        : "이 카테고리는 지역별 질문도 측정합니다. 아래 지역 선택에서 지역별 AI 추천을 확인할 수 있습니다.",
    });
  }

  return {
    source: "GenRank.com",
    attribution: "출처: GenRank.com",
    generatedAt: rankings?.meta?.generated_at || new Date().toISOString(),
    categoryKey,
    category: {
      key: cat.key || categoryKey,
      name: cat.name_ko || cat.name || curated?.name || categoryKey,
      nameEn: cat.name_en || null,
      tab: curated?.tab || cat.name_ko || categoryKey,
      blurb: curated?.blurb || null,
      ancestors: (detail?.ancestors || []).map((a) => ({ key: a.key, name: a.name_ko })),
      questions:
        cat.questions ??
        (questions?.questions
          ? questions.questions.filter((q) => q.status === "active").length
          : null),
      regionalQuestions: cat.regional_questions ?? 0,
      brands: cat.brands ?? rankings?.total ?? null,
      rollup: detail?.rollup || null,
    },
    week: {
      weekStart,
      previousWeek,
      methodologyVersion,
      apiVersion: rankings?.meta?.api_version || null,
      totalBrands: rankings?.total ?? null,
      matrixWindow,
      weeks4: weeks4.map((week) => {
        const weekMeta = (history?.weeks || []).find((w) => w.week_start === week);
        return { weekStart: week, methodologyVersion: weekMeta?.methodology_version || null };
      }),
    },
    models,
    agreement,
    report,
    ranking: {
      top: rankingRows[0] || null,
      rows: rankingRows,
      risers,
      fallers,
    },
    matrix: {
      window: matrixWindow,
      rows: matrixRows,
      modelPicks,
    },
    citations: {
      weekStart: citations?.week_start || null,
      typeTotals: citationTypeTotals
        .map((t) => ({
          type: t.type,
          label: t.label,
          responses: t.totalResponses,
          share: share(t.totalResponses, citationTypeTotalSum),
        }))
        .filter((t) => t.responses > 0),
      domains: citationDomains,
      modelProfiles: modelCitationProfiles,
    },
    questions: activeQuestions,
    regional: {
      available: regionalCurated,
      regions: regionalRegions,
    },
    partial,
  };
}

function buildLead({ topName, agreeCount, modelCount, distinctTopCount }) {
  if (!topName) return "이번 주 GenRank.com 순위를 불러왔습니다.";
  if (agreeCount === modelCount) {
    return `${topName}, ${modelCount}개 AI가 모두 가장 자주 언급한 곳`;
  }
  return `${topName}, 이번 주 1위 · ${modelCount}개 AI 중 ${agreeCount}곳의 최다 언급 · 최다 언급은 ${distinctTopCount}갈래`;
}

// ── buildQuestionResult ─────────────────────────────────────────────────────

/**
 * Trim one `/questions/{slug}/results` response into what the question view needs.
 */
export function buildQuestionResult(raw, { modelsMeta = null } = {}) {
  const question = raw?.question || {};
  const rawModels = raw?.models || [];
  const modelInfo = new Map(rawModels.map((m) => [m.model_id, m]));

  const responsesByModel = new Map();
  for (const response of raw?.responses || []) {
    responsesByModel.set(response.model_id, response);
  }

  // 4-week cells for this question (per entity × model).
  const cellEntries = raw?.cells_4w?.cells || [];
  const entityInfo = new Map((raw?.entities || []).map((e) => [e.id, e]));
  const entityMentions = new Map(); // entityId -> { modelId: { mentions, trials } }
  for (const cell of cellEntries) {
    if (modelOrderIndex(cell.model_id) === 99) continue;
    let entry = entityMentions.get(cell.entity_id);
    if (!entry) {
      entry = {};
      entityMentions.set(cell.entity_id, entry);
    }
    entry[cell.model_id] = { mentions: cell.mentions ?? 0, trials: cell.trials ?? 0 };
  }

  const orderedModelIds = [...new Set([...MODEL_ORDER, ...rawModels.map((m) => m.model_id)])].filter(
    (id) => modelOrderIndex(id) !== 99 || modelInfo.has(id)
  );

  const models = orderedModelIds
    .map((modelId) => {
      const info = modelInfo.get(modelId);
      const response = responsesByModel.get(modelId);
      if (!info) return null;
      const entities = [...(response?.entities || [])]
        .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
        .slice(0, 5)
        .map((entity) => {
          const name = entity.name || entityInfo.get(entity.id)?.name || entity.slug || "이름 없음";
          const mentionCell = entityMentions.get(entity.id)?.[modelId] || null;
          return {
            id: entity.id,
            slug: entity.slug || null,
            name,
            rank: entity.rank ?? null,
            mentions4w: mentionCell?.mentions ?? 0,
            trials4w: mentionCell?.trials ?? 0,
            entityUrl: entityUrl(entity.slug),
          };
        });

      const domainCounts = new Map();
      for (const citation of response?.citations || []) {
        if (!citation?.domain) continue;
        const prev = domainCounts.get(citation.domain) || {
          domain: citation.domain,
          count: 0,
          titles: [],
        };
        prev.count += 1;
        if (citation.title && prev.titles.length < 2 && !prev.titles.includes(citation.title)) {
          prev.titles.push(citation.title);
        }
        domainCounts.set(citation.domain, prev);
      }
      const topCitations = [...domainCounts.values()]
        .sort((a, b) => b.count - a.count)
        .slice(0, 4);

      const responseText = (response?.response_text || "").replace(/\s+/g, " ").trim();
      const excerpt = responseText
        ? `${responseText.slice(0, 240)}${responseText.length > 240 ? "…" : ""}`
        : null;

      return {
        modelId,
        name: MODEL_SHORT_LABELS[modelId] || info.name || modelId,
        provider: info.provider || MODEL_PROVIDERS[modelId] || null,
        weight: info.weight != null ? Math.round(info.weight * 100) : null,
        status: response?.status || "missing",
        responded: Boolean(response && response.status === "ok"),
        topEntities: entities,
        firstPick: entities[0] || null,
        citationCount: (response?.citations || []).length,
        topCitations,
        excerpt,
      };
    })
    .filter(Boolean);

  // Top entities by total 4-week mentions across the 6 models.
  const unionEntities = [...entityMentions.entries()]
    .map(([entityId, perModel]) => {
      const info = entityInfo.get(entityId) || {};
      const totals = orderedModelIds
        .map((modelId) => perModel[modelId]?.mentions ?? 0)
        .reduce((sum, n) => sum + n, 0);
      return {
        id: entityId,
        slug: info.slug || null,
        name: info.name || info.slug || "이름 없음",
        totalMentions: totals,
        maxMentions: Math.max(0, ...orderedModelIds.map((modelId) => perModel[modelId]?.mentions ?? 0)),
        entityUrl: entityUrl(info.slug),
      };
    })
    .filter((e) => e.totalMentions > 0)
    .sort((a, b) => b.totalMentions - a.totalMentions)
    .slice(0, 6);

  const answered = models.filter((m) => m.responded);
  const withEntities = answered.filter((m) => m.topEntities.length > 0);
  const firstPickNames = [];
  for (const model of withEntities) {
    if (!firstPickNames.includes(model.firstPick.name)) firstPickNames.push(model.firstPick.name);
  }

  let note = "";
  if (answered.length === 0) {
    note = "이 질문에는 이번 주에 응답한 AI가 없습니다.";
  } else if (withEntities.length === 0) {
    note = `${answered.length}개 AI가 답변했지만 답변에서 브랜드를 찾지 못했습니다.`;
  } else if (firstPickNames.length === 1) {
    note = `브랜드를 꼽은 ${withEntities.length}개 AI가 모두 ${eulReul(firstPickNames[0])} 첫 번째로 꼽았습니다.`;
  } else {
    note = `브랜드를 꼽은 ${withEntities.length}개 AI의 첫 번째 추천은 ${firstPickNames.length}갈래로 갈렸습니다.`;
  }
  if (unionEntities.length) {
    note += ` 최근 4주 동안 이 질문의 답변에서 가장 많이 불린 곳은 ${unionEntities[0].name}(${unionEntities[0].totalMentions}회)입니다.`;
  }

  return {
    question: {
      slug: question.slug || null,
      text: question.text || null,
      status: question.status || null,
      intent: question.intent || null,
      intentLabel: INTENT_LABELS[question.intent] || null,
      regionId: question.region_id || null,
      categories: question.categories || [],
      weekStart: raw?.week_start || null,
      methodologyVersion: raw?.methodology_version || null,
    },
    models,
    unionEntities,
    coverage: {
      answeredCount: answered.length,
      totalModels: models.length,
      modelsWithEntities: withEntities.length,
      distinctFirstPicks: firstPickNames.length,
    },
    note,
    cellsWindow: raw?.cells_4w
      ? { fromWeek: raw.cells_4w.from_week, toWeek: raw.cells_4w.to_week }
      : null,
  };
}

// ── buildRegional ───────────────────────────────────────────────────────────

/**
 * Summarise how many regions GenRank API v2 exposes for a category. Used by the
 * map legend so the screen states honestly what is published vs. what is loaded.
 */
export function buildRegionCatalog(regionsMeta, categoryKey) {
  const all = regionsMeta?.regions || [];
  if (!all.length) return null;
  const countLevel = (level) => all.filter((r) => r.level === level).length;
  const published = all.filter((r) =>
    (r.leaves || []).some((leaf) => leaf.key === categoryKey && leaf.published)
  );
  return {
    total: all.length,
    sido: countLevel("sido"),
    sigungu: countLevel("sigungu"),
    published: published.length,
    publishedSido: published.filter((r) => r.level === "sido").length,
    publishedSigungu: published.filter((r) => r.level === "sigungu").length,
  };
}

/**
 * Heatmap numbers for one region, derived only from the raw regional question result:
 * - agreement: share of AI models whose first pick is the same brand (0–1)
 * - topBrand: most-mentioned brand across the six scored models in the 4-week cells
 * - totalMentions: all brand mentions by the six scored models over the 4-week window
 */
function buildRegionHeat({ raw, models }) {
  const withEntities = models.filter((m) => m.responded && m.topEntities.length > 0);
  const nameCounts = new Map();
  for (const model of withEntities) {
    const name = model.firstPick?.name;
    if (!name) continue;
    nameCounts.set(name, (nameCounts.get(name) || 0) + 1);
  }
  let leaderName = null;
  let leaderModels = 0;
  for (const [name, count] of nameCounts.entries()) {
    if (count > leaderModels) {
      leaderName = name;
      leaderModels = count;
    }
  }
  // With a tie at one model each, no brand leads the first picks — keep the name
  // empty so the UI says the picks split instead of showing an arbitrary brand.
  if (leaderModels < 2) leaderName = null;
  const modelsWithEntities = withEntities.length;

  // cells_4w also carries extra surfaces (e.g. Bing Copilot, one trial). Keep the
  // six scored panel models so the 24-trial total matches the rest of the screen.
  const entityNames = new Map((raw?.entities || []).map((e) => [e.id, e]));
  const byEntity = new Map();
  let totalMentions = 0;
  for (const cell of raw?.cells_4w?.cells || []) {
    if (!MODEL_ORDER.includes(cell.model_id)) continue;
    const mentions = cell.mentions ?? 0;
    const trials = cell.trials ?? 0;
    let entry = byEntity.get(cell.entity_id);
    if (!entry) {
      const meta = entityNames.get(cell.entity_id);
      entry = {
        id: cell.entity_id,
        name: meta?.name || meta?.slug || "이름 없음",
        mentions: 0,
        trials: 0,
        modelIds: new Set(),
      };
      byEntity.set(cell.entity_id, entry);
    }
    entry.mentions += mentions;
    entry.trials += trials;
    if (mentions > 0) entry.modelIds.add(cell.model_id);
    totalMentions += mentions;
  }

  const brandRows = [...byEntity.values()]
    .filter((entry) => entry.mentions > 0)
    .map((entry) => ({
      id: entry.id,
      name: entry.name,
      mentions: entry.mentions,
      trials: entry.trials,
      models: entry.modelIds.size,
    }))
    .sort(
      (a, b) =>
        b.mentions - a.mentions ||
        b.models - a.models ||
        a.name.localeCompare(b.name, "ko")
    );

  return {
    agreement: {
      ratio: modelsWithEntities ? share(leaderModels, modelsWithEntities) : null,
      leaderName,
      leaderModels,
      modelsWithEntities,
      branches: nameCounts.size,
    },
    topBrand: brandRows[0] || null,
    topBrands: brandRows.slice(0, 3),
    totalMentions,
    distinctBrands: brandRows.length,
    window: raw?.cells_4w
      ? { fromWeek: raw.cells_4w.from_week || null, toWeek: raw.cells_4w.to_week || null }
      : null,
  };
}

/**
 * Build regional 6-AI recommendations for the curated regions.
 * @param {object} args
 * @param {string} args.categoryKey
 * @param {object} args.curated
 * @param {Array<{slug,name,shortName,level,regionId}>} args.regions
 * @param {Object<string, object|null>} args.resultsByRegion raw question results per region slug
 * @param {object|null} [args.catalog] region catalog summary from buildRegionCatalog
 */
export function buildRegional({ categoryKey, curated, regions, resultsByRegion, catalog = null }) {
  const regionSummaries = regions.map((region) => {
    const raw = resultsByRegion[region.slug];
    if (!raw) {
      return {
        region,
        available: false,
        note: "이 지역의 자료를 불러오지 못했습니다.",
        models: [],
        unionEntities: [],
        heat: null,
      };
    }

    const modelInfo = new Map((raw.models || []).map((m) => [m.model_id, m]));
    const responsesByModel = new Map((raw.responses || []).map((r) => [r.model_id, r]));
    const entityInfo = new Map((raw.entities || []).map((e) => [e.id, e]));

    const models = MODEL_ORDER.map((modelId) => {
      const info = modelInfo.get(modelId);
      const response = responsesByModel.get(modelId);
      if (!info) return null;
      const entities = [...(response?.entities || [])]
        .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
        .slice(0, 3)
        .map((entity) => ({
          id: entity.id,
          slug: entity.slug || null,
          name: entity.name || entityInfo.get(entity.id)?.name || entity.slug || "이름 없음",
          rank: entity.rank ?? null,
        }));

      const domainCounts = new Map();
      for (const citation of response?.citations || []) {
        if (!citation?.domain) continue;
        domainCounts.set(citation.domain, (domainCounts.get(citation.domain) || 0) + 1);
      }
      const topCitations = [...domainCounts.entries()]
        .map(([domain, count]) => ({ domain, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 3);

      return {
        modelId,
        name: MODEL_SHORT_LABELS[modelId] || info.name || modelId,
        provider: info.provider || MODEL_PROVIDERS[modelId] || null,
        status: response?.status || "missing",
        responded: response?.status === "ok",
        topEntities: entities,
        firstPick: entities[0] || null,
        citationCount: (response?.citations || []).length,
        topCitations,
      };
    }).filter(Boolean);

    const answered = models.filter((m) => m.responded);
    const withEntities = answered.filter((m) => m.topEntities.length > 0);
    const firstPickNames = [];
    for (const model of withEntities) {
      if (!firstPickNames.includes(model.firstPick.name)) firstPickNames.push(model.firstPick.name);
    }

    // Entities named in the top 3 by more than one AI in this region.
    const nameCounts = new Map();
    for (const model of withEntities) {
      for (const entity of model.topEntities) {
        nameCounts.set(entity.name, (nameCounts.get(entity.name) || 0) + 1);
      }
    }
    const sharedTop = [...nameCounts.entries()]
      .filter(([, count]) => count >= 2)
      .map(([name, count]) => ({ name, models: count }))
      .sort((a, b) => b.models - a.models)
      .slice(0, 3);

    let note;
    if (withEntities.length === 0) {
      note = `${region.name} 질문에 ${answered.length}개 AI가 답했지만 브랜드를 꼽지 못했습니다.`;
    } else if (firstPickNames.length === 1) {
      note = `${region.name}에서는 AI ${withEntities.length}곳이 모두 ${eulReul(firstPickNames[0])} 첫 번째로 꼽았습니다.`;
    } else {
      note = `${region.name}에서는 AI ${withEntities.length}곳이 서로 다른 ${firstPickNames.length}곳을 첫 번째로 꼽았습니다.`;
    }
    if (sharedTop.length) {
      note += ` ${eunNeun(sharedTop[0].name)} ${sharedTop[0].models}곳의 상위 3곳에 함께 올랐습니다.`;
    }

    return {
      region,
      available: true,
      question: {
        slug: raw.question?.slug || null,
        text: raw.question?.text || null,
        weekStart: raw.week_start || null,
        methodologyVersion: raw.methodology_version || null,
      },
      models,
      coverage: {
        answeredCount: answered.length,
        totalModels: models.length,
        modelsWithEntities: withEntities.length,
        distinctFirstPicks: firstPickNames.length,
      },
      firstPicks: withEntities.map((m) => ({ modelId: m.modelId, modelName: m.name, name: m.firstPick.name })),
      sharedTop,
      heat: buildRegionHeat({ raw, models }),
      note,
    };
  });

  const weekStarts = [...new Set(regionSummaries.map((r) => r.question?.weekStart).filter(Boolean))];
  const anyAvailable = regionSummaries.some((r) => r.available);

  return {
    categoryKey,
    categoryName: curated?.name || categoryKey,
    available: anyAvailable,
    weekStart: weekStarts[0] || null,
    catalog,
    regions: regionSummaries,
  };
}

// ── buildAssociationNetwork ─────────────────────────────────────────────────

/**
 * Build the association network drawn by the 연관분석 네트워크 chart:
 *   - brand:    AI 6곳 ↔ 상위 브랜드(주간 순위 기준) — 엣지 굵기 = 4주 언급 비율(share)
 *   - citation: AI 6곳 ↔ 상위 인용 도메인 — 엣지 굵기 = 답변 중 인용 비율(shareOfAnswers)
 *
 * Pure: reads only the insight payload that /api/insight/[category] already returns
 * (matrix + citations), so the chart costs zero extra GenRank calls.
 * `isTop` marks each AI's 1위 edge among the targets on screen — ties are kept
 * (`order === 1`), and global top picks from `matrix.modelPicks` are respected so a
 * displayed brand is never called 1위 when the AI's real top pick sits outside the
 * top 8.
 */
export function buildAssociationNetwork(insight, { brandLimit = 8, domainLimit = 8 } = {}) {
  const models = (insight?.models || []).map((model) => ({
    id: model.modelId,
    name: model.name,
    provider: model.provider || null,
  }));
  const modelIds = new Set(models.map((m) => m.id));

  // ── AI ↔ 브랜드 ─────────────────────────────────────────────────────────
  const brandPicks = new Map(
    (insight?.matrix?.modelPicks || []).map((pick) => [
      pick.modelId,
      new Set((pick.top || []).map((t) => t.name)),
    ])
  );

  const brandRows = (insight?.matrix?.rows || []).slice(0, brandLimit);
  const brandTargets = brandRows.map((row) => {
    const cells = (row.cells || []).filter((cell) => modelIds.has(cell.modelId));
    const totalMentions = cells.reduce((sum, c) => sum + (c.mentions || 0), 0);
    const totalTrials = cells.reduce((sum, c) => sum + (c.trials || 0), 0);
    return {
      id: `brand:${row.id ?? row.slug ?? row.name}`,
      name: row.name,
      rank: row.rank ?? null,
      slug: row.slug || null,
      entityUrl: row.entityUrl || null,
      totalMentions,
      totalTrials,
      share: share(totalMentions, totalTrials),
      byModel: cells
        .filter((c) => (c.mentions || 0) > 0)
        .map((c) => ({
          modelId: c.modelId,
          mentions: c.mentions,
          trials: c.trials ?? 0,
          share: c.share ?? share(c.mentions, c.trials ?? 0),
        })),
    };
  });

  const brandEdges = [];
  for (const [index, target] of brandTargets.entries()) {
    const row = brandRows[index];
    for (const cell of row.cells || []) {
      if (!modelIds.has(cell.modelId)) continue;
      const mentions = cell.mentions ?? 0;
      if (mentions <= 0) continue;
      brandEdges.push({
        id: `${cell.modelId}=>${target.id}`,
        source: cell.modelId,
        target: target.id,
        targetName: target.name,
        weight: cell.share ?? share(mentions, cell.trials ?? 0),
        share: cell.share ?? share(mentions, cell.trials ?? 0),
        mentions,
        trials: cell.trials ?? 0,
        order: null,
        isTop: false,
      });
    }
  }
  markModelTops({ models, edges: brandEdges, picksByModel: brandPicks });

  // ── AI ↔ 인용 도메인 ────────────────────────────────────────────────────
  const domainRows = [...(insight?.citations?.domains || [])]
    .filter((d) => (d.responses ?? 0) > 0)
    .sort((a, b) => (b.responses ?? 0) - (a.responses ?? 0) || a.domain.localeCompare(b.domain))
    .slice(0, domainLimit);

  const domainTargets = domainRows.map((d) => ({
    id: `domain:${d.domain}`,
    name: d.domain,
    type: d.type || "other",
    label: d.label || SOURCE_TYPE_LABELS[d.type] || d.type || "기타",
    responses: d.responses ?? 0,
    questions: d.questions ?? 0,
    models: d.models ?? 0,
    byModel: (d.byModel || [])
      .filter((m) => modelIds.has(m.modelId) && (m.responses ?? 0) > 0)
      .map((m) => ({
        modelId: m.modelId,
        responses: m.responses,
        answers: m.answers ?? 0,
        share: m.shareOfAnswers ?? share(m.responses, m.answers ?? 0),
      })),
  }));

  const citationEdges = [];
  for (const target of domainTargets) {
    for (const entry of target.byModel) {
      citationEdges.push({
        id: `${entry.modelId}=>${target.id}`,
        source: entry.modelId,
        target: target.id,
        targetName: target.name,
        weight: entry.share,
        share: entry.share,
        responses: entry.responses,
        answers: entry.answers,
        order: null,
        isTop: false,
      });
    }
  }
  markModelTops({ models, edges: citationEdges, picksByModel: null });

  return {
    models,
    brand: {
      targets: brandTargets,
      edges: brandEdges,
      window: insight?.matrix?.window || null,
    },
    citation: {
      targets: domainTargets,
      edges: citationEdges,
      weekStart: insight?.citations?.weekStart || null,
      available: domainTargets.length > 0,
    },
  };
}

// Assign each model's edge order (1 = most) and 1위 flag. Ties share the same order.
function markModelTops({ models, edges, picksByModel }) {
  for (const model of models) {
    const mine = edges.filter((edge) => edge.source === model.id);
    if (!mine.length) continue;
    mine.sort((a, b) => b.weight - a.weight || b.id.localeCompare(a.id));
    let order = 0;
    let prevWeight = null;
    mine.forEach((edge, index) => {
      if (prevWeight === null || edge.weight !== prevWeight) {
        order = index + 1;
        prevWeight = edge.weight;
      }
      edge.order = order;
    });
    const picks = picksByModel?.get(model.id) || null;
    if (picks && picks.size) {
      let matched = 0;
      for (const edge of mine) {
        if (picks.has(edge.targetName)) {
          edge.isTop = true;
          matched += 1;
        }
      }
      if (matched) continue;
    }
    // No global pick on screen (or citation mode): the heaviest edge on screen is 1위.
    for (const edge of mine) edge.isTop = edge.order === 1;
  }
}
