"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  CURATED_CATEGORIES,
  CURATED_BY_KEY,
  DEFAULT_CATEGORY,
  PARTICIPANT_NO,
  REPO_URL,
} from "@/lib/config.js";
import {
  BrandMark,
  CategoryHead,
  CitationSection,
  AiDiffSection,
  AssociationSection,
  QuestionSection,
  RegionalSection,
  SiteFooter,
  TrendSection,
  VerdictSection,
} from "@/components/InsightSections.jsx";

export default function AdvisorApp() {
  const [categoryKey, setCategoryKey] = useState(DEFAULT_CATEGORY);
  const [reloadTick, setReloadTick] = useState(0);
  const [insight, setInsight] = useState(null);
  const [insightLoading, setInsightLoading] = useState(true);
  const [insightError, setInsightError] = useState(null);

  const [questionSlug, setQuestionSlug] = useState(null);
  const [questionData, setQuestionData] = useState(null);
  const [questionLoading, setQuestionLoading] = useState(false);
  const [questionError, setQuestionError] = useState(null);

  const [regionalData, setRegionalData] = useState(null);
  const [regionalLoading, setRegionalLoading] = useState(false);
  const [regionalError, setRegionalError] = useState(null);
  const [regionSlug, setRegionSlug] = useState("busan");

  const categoryRef = useRef(categoryKey);
  const questionCache = useRef(new Map());
  const regionalCache = useRef(new Map());
  const questionRequestId = useRef(0);
  const regionalRequestId = useRef(0);

  categoryRef.current = categoryKey;
  const curated = CURATED_BY_KEY[categoryKey] || CURATED_CATEGORIES[0];

  // ── Primary data: /api/insight/[category] ──────────────────────────────
  useEffect(() => {
    const controller = new AbortController();
    setInsightLoading(true);
    setInsightError(null);
    setInsight(null);
    setQuestionSlug(null);
    setQuestionData(null);
    setQuestionError(null);
    setQuestionLoading(false);
    setRegionalData(null);
    setRegionalError(null);
    setRegionalLoading(false);

    fetch(`/api/insight/${encodeURIComponent(categoryKey)}`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));
        if (!response.ok) {
          const error = new Error(body.error || "판독 데이터를 불러오지 못했습니다.");
          error.code = body.code || `HTTP_${response.status}`;
          error.status = response.status;
          error.upstreamStatus = body.upstreamStatus;
          throw error;
        }
        return body;
      })
      .then((data) => {
        setInsight(data);
        setInsightLoading(false);
      })
      .catch((error) => {
        if (error.name === "AbortError") return;
        setInsightError({
          message: error.message || "판독 데이터를 불러오지 못했습니다.",
          code: error.code || null,
          upstreamStatus: error.upstreamStatus || null,
        });
        setInsightLoading(false);
      });

    return () => controller.abort();
  }, [categoryKey, reloadTick]);

  // ── Question results: /api/question/[slug] ─────────────────────────────
  const loadQuestion = useCallback(async (slug) => {
    if (!slug) return;
    const activeCategory = categoryRef.current;
    const requestId = ++questionRequestId.current;

    const cached = questionCache.current.get(slug);
    if (cached) {
      setQuestionData(cached);
      setQuestionError(null);
      setQuestionLoading(false);
      return;
    }

    setQuestionLoading(true);
    setQuestionError(null);
    setQuestionData(null);
    try {
      const response = await fetch(`/api/question/${encodeURIComponent(slug)}`, {
        headers: { Accept: "application/json" },
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(body.error || "질문 결과를 불러오지 못했습니다.");
        error.code = body.code || `HTTP_${response.status}`;
        throw error;
      }
      if (requestId !== questionRequestId.current || categoryRef.current !== activeCategory) return;
      questionCache.current.set(slug, body);
      setQuestionData(body);
    } catch (error) {
      if (requestId !== questionRequestId.current || categoryRef.current !== activeCategory) return;
      setQuestionError({ message: error.message || "질문 결과를 불러오지 못했습니다.", code: error.code || null });
    } finally {
      if (requestId === questionRequestId.current) setQuestionLoading(false);
    }
  }, []);

  useEffect(() => {
    if (questionSlug) loadQuestion(questionSlug);
  }, [questionSlug, loadQuestion]);

  // ── Regional results: /api/regional/[category] ─────────────────────────
  const loadRegional = useCallback(async (key) => {
    const requestId = ++regionalRequestId.current;
    const cached = regionalCache.current.get(key);
    if (cached) {
      setRegionalData(cached);
      setRegionalError(null);
      setRegionalLoading(false);
      return;
    }

    setRegionalLoading(true);
    setRegionalError(null);
    setRegionalData(null);
    try {
      const response = await fetch(`/api/regional/${encodeURIComponent(key)}`, {
        headers: { Accept: "application/json" },
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) {
        const error = new Error(body.error || "지역별 자료를 불러오지 못했습니다.");
        error.code = body.code || `HTTP_${response.status}`;
        throw error;
      }
      if (requestId !== regionalRequestId.current || categoryRef.current !== key) return;
      regionalCache.current.set(key, body);
      setRegionalData(body);
      const regions = body.regions || [];
      if (regions.length && !regions.some((r) => r.region.slug === regionSlug)) {
        setRegionSlug(regions[0].region.slug);
      }
    } catch (error) {
      if (requestId !== regionalRequestId.current || categoryRef.current !== key) return;
      setRegionalError({ message: error.message || "지역별 자료를 불러오지 못했습니다.", code: error.code || null });
    } finally {
      if (requestId === regionalRequestId.current) setRegionalLoading(false);
    }
  }, [regionSlug]);

  // After a category insight arrives, auto-load the first question and regional data.
  useEffect(() => {
    if (!insight) return;
    const firstQuestion = insight.questions?.[0]?.slug || null;
    if (firstQuestion) setQuestionSlug(firstQuestion);
    if (insight.regional?.available) {
      loadRegional(insight.categoryKey);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [insight]);

  const retryInsight = () => setReloadTick((tick) => tick + 1);
  const retryQuestion = () => {
    if (questionSlug) {
      questionCache.current.delete(questionSlug);
      loadQuestion(questionSlug);
    }
  };
  const retryRegional = () => {
    regionalCache.current.delete(categoryKey);
    loadRegional(categoryKey);
  };

  return (
    <div className="app-shell" id="top">
      <header className="topbar">
        <div className="wrap topbar-inner">
          <a className="brand" href="#top" aria-label="AI 추천 판독기 맨 위로">
            <BrandMark className="brand-mark" />
            <span>AI 추천 판독기</span>
            <small className="brand-badge">참가번호 {PARTICIPANT_NO}</small>
          </a>
          <div className="topbar-right">
            <span className="source-pill">출처: GenRank.com</span>
            <a
              className="top-link"
              href={REPO_URL}
              target="_blank"
              rel="noreferrer noopener"
            >
              GitHub
            </a>
          </div>
        </div>
      </header>

      <main className="wrap main">
        <section className="hero">
          <p className="eyebrow">GenRank 공모전 개발 트랙 · 참가번호 {PARTICIPANT_NO}</p>
          <h1>AI 6곳은 왜 서로 다른 곳을 추천할까</h1>
          <p className="hero-sub">
            은행·신용카드·보험·외식 프랜차이즈·카페·치과에서 AI 6곳이 실제로 어떤 브랜드를
            불렀는지 비교합니다. AI마다 갈리는 추천, 그 이유가 되는 인용 출처, 최근 4주 순위
            변동, 지역별 차이를 한 화면에서 읽습니다.
          </p>
          <p className="hero-meta">
            <span>측정 주 {insight?.week?.weekStart || "불러오는 중"}</span>
            <span>GenRank API v2</span>
            <span>출처: GenRank.com</span>
          </p>
        </section>

        <nav className="segments" aria-label="카테고리 선택">
          {CURATED_CATEGORIES.map((item) => (
            <button
              key={item.key}
              type="button"
              aria-pressed={item.key === categoryKey}
              onClick={() => {
                if (item.key !== categoryKey) setCategoryKey(item.key);
              }}
            >
              {item.tab}
            </button>
          ))}
        </nav>

        {insightLoading ? (
          <LoadingState category={curated} />
        ) : insightError ? (
          <div className="error-card" role="alert">
            <h2>판독 데이터를 불러오지 못했습니다</h2>
            <p>{insightError.message}</p>
            {insightError.code ? (
              <p className="error-code">오류 코드: {insightError.code}</p>
            ) : null}
            <button type="button" className="btn" onClick={retryInsight}>
              다시 시도
            </button>
          </div>
        ) : insight ? (
          <>
            {insight.fallback ? (
              <div className="banner banner-warn" role="status">
                <span>
                  <b>저장 스냅샷을 보여 주고 있습니다.</b>{" "}
                  {insight.fallbackReason?.error ||
                    "지금 GenRank API에 연결하지 못했습니다."}{" "}
                  {insight.fallbackSnapshotDate
                    ? `${insight.fallbackSnapshotDate} 수집분(측정 주 ${insight.week?.weekStart})`
                    : ""}
                  을 대신 표시합니다.
                </span>
                <button type="button" className="btn btn-ghost banner-btn" onClick={retryInsight}>
                  다시 시도
                </button>
              </div>
            ) : null}
            {!insight.fallback && insight.partial?.length ? (
              <div className="banner banner-info" role="status">
                <span>
                  <b>일부 항목을 불러오지 못했습니다.</b> 빠진 항목:{" "}
                  {insight.partial.join(", ")}. 나머지 자료로 판독을 이어 갑니다.
                </span>
                <button type="button" className="btn btn-ghost banner-btn" onClick={retryInsight}>
                  다시 시도
                </button>
              </div>
            ) : null}

            <CategoryHead data={insight} />
            <VerdictSection data={insight} />
            <AiDiffSection data={insight} />
            <AssociationSection data={insight} />
            <CitationSection data={insight} />
            <TrendSection data={insight} />
            <QuestionSection
              questions={insight.questions || []}
              selectedSlug={questionSlug}
              onSelect={(slug) => setQuestionSlug(slug)}
              questionData={questionData}
              loading={questionLoading}
              error={questionError}
              onRetry={retryQuestion}
            />
            {insight.regional?.available ? (
              <RegionalSection
                data={insight}
                regionalData={regionalData}
                loading={regionalLoading}
                error={regionalError}
                regionSlug={regionSlug}
                onSelectRegion={(slug) => setRegionSlug(slug)}
                onRetry={retryRegional}
              />
            ) : (
              <section className="section" id="regional">
                <div className="section-head">
                  <p className="eyebrow">지역별 차이</p>
                  <h2>이 카테고리는 전국 단위로 측정합니다</h2>
                  <p className="section-sub">
                    {insight.category?.name}은 GenRank.com에서 전국 질문만 측정하고 있어 지역별
                    질문이 없습니다. 지역별 질문은 카페·베이커리와 치과에서 볼 수 있습니다.
                  </p>
                </div>
              </section>
            )}
          </>
        ) : null}
      </main>

      <SiteFooter
        weekStart={insight?.week?.weekStart || null}
        methodologyVersion={insight?.week?.methodologyVersion || null}
      />
    </div>
  );
}

function LoadingState({ category }) {
  return (
    <div className="skeleton-wrap" aria-busy="true" aria-live="polite">
      <p className="loading-text">
        {category.name}의 GenRank 데이터를 불러오고 있습니다.
      </p>
      <div className="skeleton-card">
        <div className="sk-line w25" />
        <div className="sk-line sk-big" />
        <div className="sk-line w80" />
        <div className="sk-line w60" />
      </div>
      <div className="stat-grid" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <div className="skeleton-card" key={i} style={{ padding: 16 }}>
            <div className="sk-line w40" />
            <div className="sk-line sk-big" style={{ width: "70%" }} />
            <div className="sk-line w60" />
          </div>
        ))}
      </div>
      <div className="skeleton-card" aria-hidden="true">
        <div className="sk-line w40" />
        <div className="sk-line w80" />
        <div className="sk-line w60" />
      </div>
    </div>
  );
}
