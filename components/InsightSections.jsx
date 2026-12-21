"use client";

import { useState } from "react";
import {
  GENRANK_URL,
  MODEL_COLORS,
  PARTICIPANT_NO,
  REPO_URL,
  SERVICE_NAME,
  SERVICE_TAGLINE,
} from "@/lib/config.js";
import { deltaClass, deltaLabel, eulReul, fmtInt, fmtPct, fmtRankWeek, fmtScore } from "@/lib/format.js";
import { KOREA_MAP } from "@/lib/korea-map.js";
import {
  HEAT_INACTIVE_COLOR,
  HEAT_METRICS,
  getHeatMetric,
  heatColor,
  heatLegend,
  heatLevel,
} from "@/lib/heatmap.js";
import AssociationSection from "@/components/AssociationNetwork.jsx";

export { AssociationSection };

const REPORT_TAGS = {
  ranking: "주간 순위",
  ai: "AI 차이",
  source: "인용 출처",
  trend: "4주 흐름",
  regional: "지역",
};

export function BrandMark({ className = "brand-mark" }) {
  return (
    <svg className={className} viewBox="0 0 64 64" role="img" aria-label="AI 추천 판독기 로고">
      <rect width="64" height="64" rx="16" fill="#003594" />
      <rect x="13" y="34" width="9" height="16" rx="2.5" fill="#B9D9EB" />
      <rect x="27.5" y="24" width="9" height="26" rx="2.5" fill="#69B3E7" />
      <rect x="42" y="14" width="9" height="36" rx="2.5" fill="#FFFFFF" />
    </svg>
  );
}

function ExternalLink({ href, children, className }) {
  if (!href) return <span className={className}>{children}</span>;
  return (
    <a className={className} href={href} target="_blank" rel="noreferrer noopener">
      {children}
    </a>
  );
}

function ModelDot({ modelId }) {
  return (
    <span
      className="model-dot"
      style={{ background: MODEL_COLORS[modelId] || "var(--gray-8)" }}
      aria-hidden="true"
    />
  );
}

export function CategoryHead({ data }) {
  const { category, week } = data;
  return (
    <div className="category-head">
      <div>
        <h2>{category.name}</h2>
        <p className="category-blurb">
          {category.blurb ? `${category.blurb} · ` : ""}
          질문 {fmtInt(category.questions)}개 · 브랜드 {fmtInt(category.brands)}개
          {category.ancestors?.length
            ? ` · ${category.ancestors.map((a) => a.name).join(" > ")}`
            : ""}
        </p>
      </div>
      <div className="week-chip">
        측정 주 <b>{week.weekStart || "-"}</b>
        {week.methodologyVersion ? <span>방법론 {week.methodologyVersion}</span> : null}
      </div>
    </div>
  );
}

// ── 1. 판독 요약 ────────────────────────────────────────────────────────────

export function VerdictSection({ data }) {
  const { report, agreement, ranking, week, category, models } = data;
  const top = ranking.top;
  const riser = ranking.risers?.[0] || null;
  const topName = top?.name || null;
  const weeks4 = week.weeks4 || [];
  const windowText = weeks4.length
    ? `${weeks4[0].weekStart}~${weeks4[weeks4.length - 1].weekStart}`
    : "최근 4주 기록 없음";

  return (
    <section className="section" id="verdict">
      <div className="section-head">
        <p className="eyebrow">이번 주 판독 요약</p>
        <h2>{report.lead}</h2>
        <p className="section-sub">
          측정 주 {week.weekStart} · GenRank API {week.apiVersion || "v2"} · 방법론{" "}
          {week.methodologyVersion} · 출처: GenRank.com
        </p>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <p className="stat-label">주간 1위</p>
          <p className="stat-big accent">{top ? top.name : "-"}</p>
          <div className="stat-row">
            {top ? (
              <>
                <span className="delta delta-flat">{fmtScore(top.score)}점</span>
                <span className={deltaClass(top.weekDelta)}>
                  {top.weekDelta === null ? "신규" : `전주 ${top.previousRank}위 → ${top.rank}위`}
                </span>
              </>
            ) : null}
          </div>
          <p className="stat-sub">{fmtRankWeek(week.weekStart)} 기준 · 브랜드 {fmtInt(category.brands)}곳</p>
        </div>

        <div className="stat-card">
          <p className="stat-label">AI 최다 언급 일치</p>
          <p className="stat-big">
            {agreement.agreeCount} <span style={{ fontSize: "0.65em", color: "var(--muted)" }}>/ {agreement.modelCount}곳</span>
          </p>
          <div className="stat-row">
            <span className="dots" aria-label={`6개 AI 중 ${agreement.agreeCount}곳이 ${eulReul(topName)} 가장 자주 언급`}>
              {data.matrix.modelPicks.map((pick) => (
                <span
                  key={pick.modelId}
                  className={`dot ${pick.top?.some((t) => t.name === topName) ? "on" : "off"}`}
                  title={`${pick.name}: ${pick.top.map((t) => t.name).join(", ")}`}
                />
              ))}
            </span>
            <span className="stat-sub" style={{ margin: 0 }}>
              최근 4주 답변 기준
            </span>
          </div>
          <p className="stat-sub">
            {agreement.distinctTopCount}갈래 최다 언급 · 점등된 점이 {eulReul(topName)} 가장 자주 언급한 AI
          </p>
        </div>

        <div className="stat-card">
          <p className="stat-label">최다 언급 갈래</p>
          <p className="stat-big">{agreement.distinctTopCount}갈래</p>
          <p className="stat-sub" style={{ color: "var(--ink-3)", fontWeight: 650 }}>
            {agreement.distinctTopNames.join(" · ")}
          </p>
          <p className="stat-sub">AI {agreement.modelCount}곳이 가장 자주 부른 이름</p>
        </div>

        <div className="stat-card">
          <p className="stat-label">4주 급상승</p>
          {riser ? (
            <>
              <p className="stat-big">{riser.name}</p>
              <div className="stat-row">
                <span className="delta delta-up">▲{riser.delta}</span>
                <span className="stat-sub" style={{ margin: 0 }}>
                  {riser.fromRank}위 → {riser.toRank}위
                </span>
              </div>
            </>
          ) : (
            <p className="stat-big" style={{ fontSize: 18 }}>
              큰 변동 없음
            </p>
          )}
          <p className="stat-sub">{windowText} 순위 기록</p>
        </div>
      </div>

      <div className="card report-card">
        <h3>판독 리포트</h3>
        <ul className="report-list">
          {report.notes.map((note, index) => (
            <li key={`${note.kind}-${index}`}>
              <span className={`report-tag tag-${note.kind}`}>
                {REPORT_TAGS[note.kind] || note.kind}
              </span>
              <p>{note.text}</p>
            </li>
          ))}
        </ul>
        <p className="caution">{report.caution}</p>
      </div>
    </section>
  );
}

// ── 2. AI 6곳 추천 차이 ─────────────────────────────────────────────────────

function heatStyle(shareValue, maxShare) {
  if (!shareValue) return {};
  const ratio = Math.min(1, shareValue / (maxShare || 1));
  const alpha = 0.08 + ratio * 0.8;
  return {
    background: `rgba(0, 53, 148, ${alpha.toFixed(3)})`,
    color: alpha > 0.46 ? "#ffffff" : "var(--ink)",
  };
}

export function AiDiffSection({ data }) {
  const { matrix, ranking, agreement, week } = data;
  const topName = ranking.top?.name;
  const rows = matrix.rows.slice(0, 10);
  const maxShare = Math.max(
    0.0001,
    ...matrix.rows.flatMap((row) => row.cells.map((cell) => cell.share))
  );
  const window = matrix.window || {};
  const trialsPerModel = matrix.rows[0]?.cells?.[0]?.trials ?? null;

  return (
    <section className="section" id="ai-diff">
      <div className="section-head">
        <p className="eyebrow">AI 서비스별 차이</p>
        <h2>6개 AI는 주로 누구를 불렀나</h2>
        <p className="section-sub">
          최근 4주({window.from_week}~{window.to_week}) 답변에서 브랜드가 나온 비율입니다. AI마다
          가장 높은 브랜드에 「최다」 표시를 붙였고, 카테고리 1위({topName})와 다른 곳을 가장
          자주 부른 AI는 따로 표시했습니다.
        </p>
      </div>

      <div className="model-pick-grid">
        {matrix.modelPicks.map((pick) => {
          const isAgree = pick.top.some((t) => t.name === topName);
          return (
            <article
              key={pick.modelId}
              className={`model-pick-card ${isAgree ? "" : "is-dissent"}`}
            >
              <div className="model-head">
                <ModelDot modelId={pick.modelId} />
                <span className="model-name">{pick.name}</span>
                <span className="model-provider">{pick.provider}</span>
              </div>
              <p className="pick-label">
                {pick.tied ? "공동 최다 언급" : "최다 언급"}
                {isAgree ? (
                  <span className="badge badge-up">1위와 일치</span>
                ) : (
                  <span className="badge badge-dissent">다른 선택</span>
                )}
              </p>
              <p className="pick-name">
                {pick.top.length
                  ? pick.top.map((t) => t.name).join(" · ")
                  : "자료 없음"}
              </p>
              {pick.top.length ? (
                <p className="pick-stat">
                  {pick.top[0].mentions}/{pick.top[0].trials}회 답변 · {fmtPct(pick.top[0].share)}
                  {pick.weight ? ` · 패널 가중치 ${pick.weight}%` : ""}
                </p>
              ) : null}
            </article>
          );
        })}
      </div>

      <div className="card table-card">
        <h3>브랜드 × AI 언급 비율 (상위 10개)</h3>
        <div className="table-scroll">
          <table className="heatmap">
            <thead>
              <tr>
                <th className="sticky-col">브랜드 (주간 순위)</th>
                {data.models.map((model) => (
                  <th key={model.modelId} scope="col">
                    <ModelDot modelId={model.modelId} />
                    {model.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id || row.slug || row.name}>
                  <th scope="row" className="sticky-col">
                    <span className="rank-num">{row.rank}</span>
                    <ExternalLink href={row.entityUrl}>{row.name}</ExternalLink>
                  </th>
                  {row.cells.map((cell, idx) => {
                    const isTop = matrix.modelPicks[idx]?.top?.some((t) => t.name === row.name);
                    return (
                      <td
                        key={cell.modelId}
                        className={`${cell.share === 0 ? "is-zero" : ""} ${isTop ? "is-top" : ""}`}
                        style={heatStyle(cell.share, maxShare)}
                        title={`${cell.modelId} · ${cell.mentions}/${cell.trials}회 답변 (${fmtPct(
                          cell.share
                        )})`}
                      >
                        {cell.share === 0 ? "0%" : fmtPct(cell.share)}
                        {isTop ? <span className="cell-crown">최다</span> : null}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="table-note">
          한 칸의 비율은 그 AI가 해당 브랜드를 답변에서 언급한 비율(언급 횟수 ÷ 답변 수)입니다.
          {trialsPerModel
            ? ` 이번 카테고리에서 AI 한 곳당 4주 동안 측정한 답변은 ${trialsPerModel}건입니다.`
            : ""}{" "}
          진한 칸일수록 자주 불렸습니다. 셀에 마우스를 올리면 정확한 횟수가 보입니다. 공동 최다
          언급은 언급 횟수가 같은 브랜드가 둘 이상일 때 붙습니다.
        </p>
      </div>

      <p className="table-note" style={{ marginTop: 10 }}>
        GenRank.com은 카테고리 × AI 별 답변 수(trials)와 언급 수(mentions)를 발표합니다. 이 표는
        두 수를 그대로 나눠 비율로 보여 주며, 임의로 점수를 다시 매기지 않습니다.
      </p>
    </section>
  );
}

// ── 3. 인용 출처 ────────────────────────────────────────────────────────────

export function CitationSection({ data }) {
  const { citations, models } = data;
  const modelName = Object.fromEntries(models.map((m) => [m.modelId, m.name]));
  const profiles = citations.modelProfiles || [];
  const typeTotals = citations.typeTotals || [];
  const domains = citations.domains || [];
  const hasCitationData = profiles.some((profile) => profile.answers > 0) || domains.length > 0;

  return (
    <section className="section" id="citations">
      <div className="section-head">
        <p className="eyebrow">인용 출처</p>
        <h2>같은 질문인데 왜 답이 다를까</h2>
        <p className="section-sub">
          AI 6곳이 답을 만들 때 근거로 인용한 사이트의 유형과 도메인입니다. 측정 주{" "}
          {citations.weekStart}의 카테고리 답변 기준이며, 출처 유형은 GenRank.com 분류를 그대로
          씁니다.
        </p>
      </div>

      {!hasCitationData ? (
        <div className="card">
          <p className="empty-text">
            이번에 인용 출처 자료를 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.
          </p>
        </div>
      ) : null}

      {hasCitationData ? (
        <>
      <div className="citation-grid">
        {profiles.map((profile) => (
          <article className="card cite-card" key={profile.modelId}>
            <div className="model-head">
              <ModelDot modelId={profile.modelId} />
              <span className="model-name">{profile.name}</span>
              <span className="cite-rate">
                {profile.citedAnswers}/{profile.answers} 답변 인용
              </span>
            </div>
            <div
              className="type-bar"
              role="img"
              aria-label={`${profile.name}의 출처 유형 구성`}
            >
              {profile.typeMix.map((type) => (
                <span
                  key={type.type}
                  style={{
                    width: `${Math.max(2, type.shareOfType * 100)}%`,
                    background: `var(--type-${type.type})`,
                  }}
                  title={`${type.label} ${type.responses}건 (${fmtPct(type.shareOfType)})`}
                />
              ))}
            </div>
            <div className="cite-types">
              {profile.typeMix.slice(0, 3).map((type) => (
                <span className="mini-label" key={type.type}>
                  <i style={{ background: `var(--type-${type.type})` }} />
                  {type.label} {fmtPct(type.shareOfType)}
                </span>
              ))}
            </div>
            {profile.topDomains.length ? (
              <ul className="domain-list">
                {profile.topDomains.map((domain) => (
                  <li key={domain.domain}>
                    <span>{domain.domain}</span>
                    <span className="domain-meta">
                      {domain.label} · {domain.responses}/{profile.answers}답변
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="empty-text">이번 주에 분류된 인용 도메인이 없습니다.</p>
            )}
          </article>
        ))}
      </div>

      <div className="card legend-card">
        <h3>출처 유형 안내</h3>
        <div className="legend-grid">
          {typeTotals.map((type) => (
            <span key={type.type}>
              <i
                className="legend-swatch"
                style={{ background: `var(--type-${type.type})` }}
              />
              {type.label} <b>{fmtInt(type.responses)}건</b> ({fmtPct(type.share)})
            </span>
          ))}
        </div>
        <p className="table-note">
          유형별 건수는 AI 6곳의 응답에서 해당 유형을 인용한 횟수를 합한 값입니다. 한 답변이 여러
          유형을 인용하면 유형마다 한 번씩 잡힙니다. 「기타」는 GenRank.com의 자동 분류에서 기타로
          묶인 기업·전문 사이트 도메인입니다.
        </p>
      </div>

      <div className="card table-card">
        <h3>상위 인용 도메인</h3>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>도메인</th>
                <th>유형</th>
                <th>인용 답변</th>
                <th>질문</th>
                <th>이 도메인을 인용한 AI (건수)</th>
              </tr>
            </thead>
            <tbody>
              {domains.slice(0, 8).map((domain) => (
                <tr key={domain.domain}>
                  <td>
                    <b>{domain.domain}</b>
                  </td>
                  <td>
                    <span
                      className="type-pill"
                      style={{ "--type-color": `var(--type-${domain.type})` }}
                    >
                      {domain.label}
                    </span>
                  </td>
                  <td>{fmtInt(domain.responses)}건</td>
                  <td>{fmtInt(domain.questions)}개</td>
                  <td>
                    <div className="model-flags">
                      {domain.byModel
                        .filter((item) => item.responses > 0)
                        .map((item) => (
                          <span
                            className="model-flag"
                            key={item.modelId}
                            title={`${modelName[item.modelId] || item.modelId}: ${item.responses}건 / 답변 ${item.answers}건`}
                          >
                            <i style={{ background: MODEL_COLORS[item.modelId] || "var(--gray-8)" }} />
                            {modelName[item.modelId] || item.modelId} {item.responses}
                          </span>
                        ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="table-note">
          도메인 칸의 「인용 답변」은 그 도메인을 인용한 답변 수(기준: {citations.weekStart} 주)입니다.
          같은 답변에서 여러 페이지를 인용해도 답변은 한 번으로 셉니다.
        </p>
      </div>
        </>
      ) : null}
    </section>
  );
}

// ── 4. 4주 흐름 ─────────────────────────────────────────────────────────────

function Sparkline({ points, weeks }) {
  const valid = points
    .map((rank, index) => ({ rank, index }))
    .filter((item) => item.rank !== null && item.rank !== undefined);
  if (!valid.length) return <span className="empty-text">-</span>;

  const width = 92;
  const height = 28;
  const padX = 6;
  const padY = 5;
  const ranks = valid.map((item) => item.rank);
  const min = Math.min(...ranks);
  const max = Math.max(...ranks);
  const span = Math.max(1, max - min);
  const x = (index) => padX + (index / Math.max(1, points.length - 1)) * (width - padX * 2);
  const y = (rank) => padY + ((rank - min) / span) * (height - padY * 2);

  const label = points
    .map((rank, index) => `${weeks?.[index]?.weekStart || index}: ${rank === null ? "-" : `${rank}위`}`)
    .join(" / ");

  return (
    <svg
      className="sparkline"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
    >
      <title>{label}</title>
      {valid.length > 1 ? (
        <polyline
          points={valid.map((item) => `${x(item.index).toFixed(1)},${y(item.rank).toFixed(1)}`).join(" ")}
        />
      ) : null}
      {valid.map((item, idx) => (
        <circle
          key={`${item.index}-${item.rank}`}
          cx={x(item.index).toFixed(1)}
          cy={y(item.rank).toFixed(1)}
          r={idx === valid.length - 1 ? 3.4 : 2.6}
          className={idx === valid.length - 1 ? "last" : ""}
        />
      ))}
    </svg>
  );
}

function MoverCard({ title, caption, kind, items, emptyText }) {
  const isUp = kind === "up";
  return (
    <div className={`card mover-card ${isUp ? "mover-up" : "mover-down"}`}>
      <div className="mover-header">
        <span className="mover-label">{title}</span>
        <span className="mover-caption">{caption}</span>
      </div>
      {items.length ? (
        items.map((item) => (
          <div className="mover-row" key={item.id || item.slug || item.name}>
            <ExternalLink href={item.entityUrl}>
              <span className="mover-name">{item.name}</span>
            </ExternalLink>
            <span className="mover-pos">
              {item.fromRank}위 → {item.toRank}위
            </span>
            <span className={`delta ${isUp ? "delta-up" : "delta-down"}`}>
              {isUp ? "▲" : "▼"}
              {Math.abs(item.delta)}
            </span>
          </div>
        ))
      ) : (
        <p className="empty-text">{emptyText}</p>
      )}
    </div>
  );
}

export function TrendSection({ data }) {
  const { ranking, week } = data;
  const rows = ranking.rows.slice(0, 10);
  const weeks = week.weeks4 || [];
  const from = weeks[0]?.weekStart || "-";
  const to = weeks[weeks.length - 1]?.weekStart || "-";

  return (
    <section className="section" id="trend">
      <div className="section-head">
        <p className="eyebrow">4주 흐름</p>
        <h2>이번 주 순위와 4주 사이 움직임</h2>
        <p className="section-sub">
          {weeks.length
            ? `주간 순위는 ${week.weekStart}(한국 시간 일요일 시작) 기준이고, 4주 변화는 ${from}~${to} 순위 기록을 비교한 값입니다. 순위 숫자가 작을수록 상위입니다.`
            : `주간 순위는 ${week.weekStart}(한국 시간 일요일 시작) 기준입니다. 이번에 4주 순위 기록을 불러오지 못해 주간 순위만 보여 줍니다.`}
        </p>
      </div>

      <div className="mover-grid">
        <MoverCard
          title="4주 사이 많이 오른 곳"
          caption={`${from} → ${to}`}
          kind="up"
          items={ranking.risers || []}
          emptyText="최근 4주 기록에서 순위가 오른 브랜드가 없습니다."
        />
        <MoverCard
          title="4주 사이 많이 내린 곳"
          caption={`${from} → ${to}`}
          kind="down"
          items={ranking.fallers || []}
          emptyText="최근 4주 기록에서 순위가 내린 브랜드가 없습니다."
        />
      </div>

      <div className="card table-card">
        <h3>주간 순위 상위 10</h3>
        <div className="table-scroll">
          <table className="data-table rank-table">
            <thead>
              <tr>
                <th>순위</th>
                <th>브랜드</th>
                <th>점수</th>
                <th>전주 대비</th>
                <th>4주 변화</th>
                <th>4주 추이</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id || row.slug || row.name}>
                  <td className="rank-cell">
                    <span className="rank-num">{row.rank}</span>
                  </td>
                  <td>
                    <ExternalLink href={row.entityUrl}>
                      <b>{row.name}</b>
                    </ExternalLink>
                  </td>
                  <td className="num">{fmtScore(row.score)}</td>
                  <td>
                    <span className={deltaClass(row.weekDelta)}>
                      {deltaLabel(row.weekDelta)}
                    </span>
                  </td>
                  <td>
                    <span className={deltaClass(row.fourWeekDelta)}>
                      {deltaLabel(row.fourWeekDelta)}
                    </span>
                  </td>
                  <td>
                    <Sparkline points={row.points} weeks={weeks} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="table-note">
          점수는 GenRank.com 점수(score)로, 같은 카테고리·같은 주 안에서만 비교할 수 있습니다. 4주
          추이 선은 위쪽이 상위 순위입니다. 「신규」는 비교할 이전 주 기록이 없다는 뜻입니다.
        </p>
      </div>
    </section>
  );
}

// ── 5. 질문별 6곳 답변 비교 ────────────────────────────────────────────────

function AnswerCard({ model, showFourWeek = false }) {
  const firstThree = model.topEntities.slice(0, 3);
  return (
    <article className="answer-card">
      <div className="model-head">
        <ModelDot modelId={model.modelId} />
        <h4>{model.name}</h4>
        <span className="model-provider">{model.provider}</span>
      </div>
      {model.responded ? (
        firstThree.length ? (
          <ol className="pick-list">
            {firstThree.map((entity, index) => (
              <li key={entity.id || entity.slug || entity.name}>
                <span className="pick-rank">{index + 1}</span>
                <ExternalLink href={entity.entityUrl}>
                  <span className="pick-brand">{entity.name}</span>
                </ExternalLink>
                {showFourWeek ? (
                  <span className="pick-4w">
                    {entity.trials4w ? `4주 중 ${entity.mentions4w}/${entity.trials4w}회` : ""}
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        ) : (
          <p className="empty-text">답변에서 브랜드를 꼽지 않았습니다.</p>
        )
      ) : (
        <p className="empty-text">
          {model.status === "empty"
            ? "이번 주에 AI 답변이 비어 있었습니다."
            : model.status === "failed"
              ? "이번 주 AI 호출이 실패했습니다."
              : "이번 주 답변이 없습니다."}
        </p>
      )}
      {model.topCitations?.length ? (
        <div className="cite-chips">
          {model.topCitations.map((citation) => (
            <span
              className="cite-chip"
              key={citation.domain}
              title={citation.titles?.length ? citation.titles.join(" / ") : citation.domain}
            >
              {citation.domain}
              {citation.count > 1 ? ` ×${citation.count}` : ""}
            </span>
          ))}
        </div>
      ) : null}
      {showFourWeek && model.excerpt ? (
        <details className="excerpt">
          <summary>AI 답변 일부 보기</summary>
          <p>{model.excerpt}</p>
        </details>
      ) : null}
    </article>
  );
}

export function QuestionSection({
  questions,
  selectedSlug,
  onSelect,
  questionData,
  loading,
  error,
  onRetry,
}) {
  return (
    <section className="section" id="questions">
      <div className="section-head">
        <p className="eyebrow">질문 하나씩 보기</p>
        <h2>같은 질문에 6개 AI는 누구를 꼽았나</h2>
        <p className="section-sub">
          GenRank.com이 AI 6곳에 실제로 물은 질문입니다. 질문을 고르면 각 AI의 답변에서 이름이
          나온 브랜드(순서대로)와 인용한 도메인을 볼 수 있습니다.
        </p>
      </div>

      <div className="question-tabs" role="group" aria-label="질문 선택">
        {questions.map((question) => (
          <button
            key={question.slug}
            type="button"
            className="q-tab"
            aria-pressed={question.slug === selectedSlug}
            onClick={() => onSelect(question.slug)}
          >
            <span className="q-tab-text">{question.text}</span>
            {question.intentLabel ? (
              <span className="q-tab-meta">{question.intentLabel}</span>
            ) : null}
          </button>
        ))}
      </div>

      {!questions?.length ? (
        <div className="card">
          <p className="empty-text">질문 목록을 이번에 불러오지 못했습니다. 잠시 뒤 다시 시도해 주세요.</p>
        </div>
      ) : null}

      {loading ? (
        <div className="card question-panel" aria-busy="true" aria-live="polite">
          <p className="loading-text">질문 결과를 불러오고 있습니다.</p>
          <div className="sk-line w60" />
          <div className="sk-line w80" />
        </div>
      ) : error ? (
        <div className="error-card" role="alert">
          <h2>질문 결과를 불러오지 못했습니다</h2>
          <p>{error.message}</p>
          {error.code ? <p className="error-code">오류 코드: {error.code}</p> : null}
          <button type="button" className="btn" onClick={onRetry}>
            다시 시도
          </button>
        </div>
      ) : questionData ? (
        <div className="card question-panel">
          {questionData.fallback ? (
            <div className="banner banner-warn" style={{ marginTop: 0, marginBottom: 12 }}>
              <span>
                <b>저장 스냅샷입니다.</b> 지금 GenRank API에 연결하지 못해{" "}
                {questionData.fallbackSnapshotDate || "저장된"} 수집분을 보여 줍니다.
              </span>
            </div>
          ) : null}
          <div className="q-head">
            <p className="eyebrow">
              질문 · 측정 주 {questionData.question.weekStart} · 방법론{" "}
              {questionData.question.methodologyVersion}
              {questionData.question.intentLabel
                ? ` · ${questionData.question.intentLabel}`
                : ""}
            </p>
            <h3>{questionData.question.text}</h3>
            <p className="q-note">{questionData.note}</p>
          </div>

          <div className="answer-grid">
            {questionData.models.map((model) => (
              <AnswerCard key={model.modelId} model={model} showFourWeek />
            ))}
          </div>

          {questionData.unionEntities?.length ? (
            <div className="union-block">
              <h4>
                이 질문에서 4주간 가장 많이 불린 브랜드
                <span style={{ fontWeight: 600, fontSize: 12, color: "var(--muted)", marginLeft: 8 }}>
                  {questionData.cellsWindow
                    ? `${questionData.cellsWindow.fromWeek}~${questionData.cellsWindow.toWeek}`
                    : ""}
                </span>
              </h4>
              <div className="union-list">
                {questionData.unionEntities.map((entity) => {
                  const max = questionData.unionEntities[0].totalMentions || 1;
                  return (
                    <div className="union-row" key={entity.id || entity.slug || entity.name}>
                      <ExternalLink href={entity.entityUrl}>
                        <span>{entity.name}</span>
                      </ExternalLink>
                      <div className="union-bar" aria-hidden="true">
                        <span style={{ width: `${(entity.totalMentions / max) * 100}%` }} />
                      </div>
                      <b>{entity.totalMentions}회</b>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

// ── 6. 지역별 차이 — 대한민국 지도 히트맵 ────────────────────────────────────

function RegionHeatTooltip({ item, metric, scale }) {
  const { region, heat } = item;
  if (!heat) {
    return (
      <div className="map-tooltip-body">
        <b>{region.name}</b>
        <p>{item.note || "이 지역 자료를 불러오지 못했습니다."}</p>
      </div>
    );
  }
  const value = metric.value(item);
  const level = heatLevel(value, scale);
  const top = heat.topBrand;
  const agree = heat.agreement;
  const agreePct =
    agree && agree.ratio !== null ? `${Math.round(agree.ratio * 100)}%` : "-";

  return (
    <div className="map-tooltip-body">
      <div className="tt-head">
        <b>{region.name}</b>
        <span className="tt-value" style={{ background: heatColor(level) }}>
          {value === null ? "-" : metric.format(value)}
        </span>
      </div>
      <p className="tt-metric">{metric.label}</p>
      {top ? (
        <p className="tt-brand">
          4주 최다 언급 · <b>{top.name}</b> {top.mentions}회/{top.trials}회 답변
        </p>
      ) : null}
      <ul className="tt-list">
        <li>
          AI 첫 추천 일치도 {agreePct}
          {agree?.leaderName
            ? ` (${agree.leaderName}, AI ${agree.leaderModels}/${agree.modelsWithEntities}곳)`
            : agree
              ? ` (${agree.branches}갈래로 갈림)`
              : ""}
        </li>
        <li>
          4주 언급 총 {heat.totalMentions}회 · 브랜드 {heat.distinctBrands}곳
        </li>
      </ul>
      <p className="tt-hint">클릭하면 AI 6곳별 추천을 봅니다</p>
    </div>
  );
}

function RegionHeatMap({
  regions,
  metric,
  scale,
  selectedSlug,
  hoverSlug,
  onHover,
  onSelectRegion,
}) {
  const regionByMapId = new Map(
    regions.map((item) => [item.region.mapId || item.region.slug, item])
  );
  const pointItems = regions.filter(
    (item) => item.region.mapKind === "point" && KOREA_MAP.regionPoints[item.region.mapId]
  );
  const isShapeRegion = (province) => {
    const item = regionByMapId.get(province.id);
    return Boolean(item && item.region.mapKind !== "point");
  };

  const bindRegion = (item) => {
    const slug = item.region.slug;
    const isSelected = slug === selectedSlug;
    const isHover = slug === hoverSlug;
    const value = metric.value(item);
    const label = value === null ? "-" : metric.format(value);
    return {
      label,
      level: heatLevel(value, scale),
      ariaLabel: `${item.region.name} — ${metric.label} ${label}${
        item.heat?.topBrand ? `, 4주 최다 언급 ${item.heat.topBrand.name} ${item.heat.topBrand.mentions}회` : ""
      }`,
      className: `region-hit${isSelected ? " is-selected" : ""}${isHover ? " is-hover" : ""}`,
      isSelected,
      handlers: {
        role: "button",
        tabIndex: 0,
        "aria-pressed": isSelected,
        "data-region": slug,
        onClick: () => onSelectRegion(slug),
        onKeyDown: (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onSelectRegion(slug);
          }
        },
        onMouseEnter: () => onHover(slug),
        onMouseLeave: () => onHover(null),
        onFocus: () => onHover(slug),
        onBlur: () => onHover(null),
      },
    };
  };

  return (
    <svg
      className="kr-map"
      viewBox={KOREA_MAP.viewBox}
      role="img"
      aria-label="대한민국 시도 지도에 지역별 AI 추천 히트맵을 표시했습니다. 색이 짙을수록 값이 큽니다."
    >
      {/* 이 화면에서 불러오지 않은 시도 — Cool Gray */}
      {KOREA_MAP.provinces.map((province) =>
        isShapeRegion(province) ? null : (
          <path
            key={`base-${province.id}`}
            d={province.d}
            className="province-shape"
            fillRule="evenodd"
            data-province={province.id}
          >
            <title>{province.name} · 이 화면에서 불러오지 않은 지역</title>
          </path>
        )
      )}

      {/* 회색 지역 이름 */}
      {KOREA_MAP.provinces.map((province) =>
        isShapeRegion(province) ? null : (
          <text
            key={`label-${province.id}`}
            x={province.label[0]}
            y={province.label[1]}
            className="province-label"
            textAnchor="middle"
            aria-hidden="true"
          >
            {province.shortName}
          </text>
        )
      )}

      {/* 이 화면에서 불러온 광역시·도 — 히트맵 */}
      {KOREA_MAP.provinces.map((province) => {
        if (!isShapeRegion(province)) return null;
        const item = regionByMapId.get(province.id);
        const bound = bindRegion(item);
        return (
          <g key={province.id} className={bound.className} aria-label={bound.ariaLabel} {...bound.handlers}>
            <path
              d={province.d}
              className="region-shape"
              fillRule="evenodd"
              style={{ fill: heatColor(bound.level) }}
            />
            <text
              x={province.label[0]}
              y={province.label[1]}
              className="region-label-name"
              textAnchor="middle"
              aria-hidden="true"
            >
              {province.shortName}
            </text>
            <text
              x={province.label[0]}
              y={province.label[1] + 18}
              className="region-label-value"
              textAnchor="middle"
              aria-hidden="true"
            >
              {bound.label}
            </text>
          </g>
        );
      })}

      {/* 수원시 — 경기도 안의 시군구 측정 지역이라 점으로 표시 */}
      {pointItems.map((item) => {
        const point = KOREA_MAP.regionPoints[item.region.mapId];
        const bound = bindRegion(item);
        return (
          <g key={item.region.slug} className={bound.className} aria-label={bound.ariaLabel} {...bound.handlers}>
            <circle
              cx={point.x}
              cy={point.y}
              r="13"
              className="region-shape region-dot"
              style={{ fill: heatColor(bound.level) }}
            />
            <text x={point.label[0]} y={point.label[1]} className="region-label-name" aria-hidden="true">
              {item.region.shortName}
            </text>
            <text x={point.label[0]} y={point.label[1] + 18} className="region-label-value" aria-hidden="true">
              {bound.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function RegionalSection({
  data,
  regionalData,
  loading,
  error,
  regionSlug,
  onSelectRegion,
  onRetry,
}) {
  const [metricId, setMetricId] = useState(HEAT_METRICS[0].id);
  const [hoverSlug, setHoverSlug] = useState(null);

  const regions = regionalData?.regions || [];
  const selected = regions.find((item) => item.region.slug === regionSlug) || regions[0] || null;
  const metric = getHeatMetric(metricId);
  const { scale, steps } = heatLegend(metric, regions);
  const valuedCount = regions.filter((item) => metric.value(item) !== null).length;

  const hoverItem = regions.find((item) => item.region.slug === hoverSlug) || null;
  let hoverAnchor = null;
  if (hoverItem) {
    const mapId = hoverItem.region.mapId || hoverItem.region.slug;
    if (hoverItem.region.mapKind === "point") {
      const point = KOREA_MAP.regionPoints[mapId];
      hoverAnchor = point ? { x: point.x, y: point.y } : null;
    } else {
      const province = KOREA_MAP.provinces.find((prov) => prov.id === mapId);
      hoverAnchor = province ? { x: province.label[0], y: province.label[1] } : null;
    }
  }
  const tooltipLeft = hoverAnchor
    ? Math.min(0.72, Math.max(0.28, hoverAnchor.x / KOREA_MAP.width))
    : 0.5;
  const tooltipTop = hoverAnchor ? hoverAnchor.y / KOREA_MAP.height : 0.5;
  const tooltipBelow = hoverAnchor ? tooltipTop < 0.22 : false;

  const catalog = regionalData?.catalog || null;

  return (
    <section className="section" id="regional">
      <div className="section-head">
        <p className="eyebrow">지역별 차이</p>
        <h2>같은 카페·치과라도 지역마다 AI 추천이 다릅니다</h2>
        <p className="section-sub">
          GenRank.com은 {data.category.name}를 전국 질문과 별도로 지역 질문으로 측정합니다. 지도에서
          지역을 고르면 그 지역의 AI 6곳별 첫 추천 브랜드와 인용 출처가 바로 바뀝니다. 지도의 색은
          고른 지표에 따라 지역별 수치를 나타냅니다.
        </p>
      </div>

      {loading ? (
        <div className="card" aria-busy="true" aria-live="polite">
          <p className="loading-text">지역별 AI 추천을 불러오고 있습니다.</p>
          <div className="sk-line w40" />
          <div className="sk-line w80" />
        </div>
      ) : error ? (
        <div className="error-card" role="alert">
          <h2>지역별 자료를 불러오지 못했습니다</h2>
          <p>{error.message}</p>
          {error.code ? <p className="error-code">오류 코드: {error.code}</p> : null}
          <button type="button" className="btn" onClick={onRetry}>
            다시 시도
          </button>
        </div>
      ) : regionalData ? (
        <>
          {regionalData.fallback ? (
            <div className="banner banner-warn" style={{ marginTop: 0, marginBottom: 12 }}>
              <span>
                <b>저장 스냅샷입니다.</b> 지금 GenRank API에 연결하지 못해{" "}
                {regionalData.fallbackSnapshotDate || "저장된"} 수집분을 보여 줍니다.
              </span>
            </div>
          ) : null}
          {regionalData.partial?.length ? (
            <div className="banner banner-info" style={{ marginTop: 0, marginBottom: 12 }}>
              <span>
                <b>일부 지역을 불러오지 못했습니다.</b> 빠진 지역:{" "}
                {regionalData.partial.join(", ")}
              </span>
            </div>
          ) : null}

          <div className="region-chips" role="group" aria-label="지역 선택">
            {regions.map((item) => (
              <button
                key={item.region.slug}
                type="button"
                aria-pressed={selected?.region.slug === item.region.slug}
                onClick={() => onSelectRegion(item.region.slug)}
              >
                {item.region.shortName}
              </button>
            ))}
          </div>

          <div className="region-layout">
            <div className="card region-map-card">
              <div className="region-map-head">
                <div>
                  <h3>대한민국 지역 히트맵</h3>
                  <p className="map-week">
                    측정 주 {regionalData.weekStart || "-"} · 지역 질문 {regions.length}곳
                  </p>
                </div>
              </div>

              <div className="metric-toggle" role="group" aria-label="히트맵 지표 선택">
                {HEAT_METRICS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={option.id === metric.id}
                    onClick={() => setMetricId(option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              <div className="map-frame">
                <RegionHeatMap
                  regions={regions}
                  metric={metric}
                  scale={scale}
                  selectedSlug={selected?.region.slug || null}
                  hoverSlug={hoverSlug}
                  onHover={setHoverSlug}
                  onSelectRegion={onSelectRegion}
                />
                {hoverItem && hoverAnchor ? (
                  <div
                    className={`map-tooltip ${tooltipBelow ? "is-below" : ""}`}
                    role="status"
                    style={{ left: `${(tooltipLeft * 100).toFixed(1)}%`, top: `${(tooltipTop * 100).toFixed(1)}%` }}
                  >
                    <RegionHeatTooltip item={hoverItem} metric={metric} scale={scale} />
                  </div>
                ) : null}
              </div>

              <div className="map-legend" aria-label={`${metric.label} 색상 범례`}>
                {steps.map((step) => (
                  <span className="legend-step" key={step.level}>
                    <i style={{ background: step.color }} />
                    {step.label}
                  </span>
                ))}
                <span className="legend-step legend-inactive">
                  <i style={{ background: HEAT_INACTIVE_COLOR }} />
                  이 화면에서 불러오지 않은 지역
                </span>
              </div>
              <p className="map-help">
                {metric.help} 색이 짙을수록 값이 큽니다.
                {scale && !scale.single
                  ? ` 이 화면의 ${valuedCount}개 지역 값 범위 ${metric.format(scale.min)}~${metric.format(scale.max)}를 4단계로 나눴습니다.`
                  : ""}
              </p>
              {catalog ? (
                <p className="map-note">
                  GenRank API v2는 광역 {catalog.sido}곳·시군구 {catalog.sigungu}곳의 지역을
                  제공합니다. 이 카테고리는 그중 {catalog.published}곳(광역 {catalog.publishedSido}·시군구{" "}
                  {catalog.publishedSigungu})에서 지역 질문이 공개되어 있고, 이 화면은 호출 한도와 응답
                  속도를 지키려고 {regions.length}곳만 불러와 6시간 동안 캐시합니다.
                </p>
              ) : null}
              <p className="map-note">
                지도 경계는{" "}
                <a href={KOREA_MAP.attributionUrl} target="_blank" rel="noreferrer noopener">
                  Natural Earth
                </a>{" "}
                1:10m 시도 경계(퍼블릭 도메인)를 단순화해 직접 그렸습니다. 울릉도·독도·백령도 등 먼
                섬은 생략했습니다.
              </p>
            </div>

            {selected ? (
              selected.available ? (
                <div className="card region-detail" data-region={selected.region.slug}>
                  <div className="region-detail-head">
                    <p className="eyebrow">
                      선택한 지역 · {selected.region.level === "sido" ? "광역시·도" : "시군구"} · 측정 주{" "}
                      {selected.question?.weekStart}
                    </p>
                    <h3 className="region-detail-name">{selected.region.name}</h3>
                    <p className="q-note">{selected.note}</p>
                  </div>

                  <div className="region-stat-row">
                    <div className="region-stat">
                      <span className="region-stat-label">4주 최다 언급 브랜드</span>
                      <b className="region-stat-big">{selected.heat?.topBrand?.name || "-"}</b>
                      <span className="region-stat-sub">
                        {selected.heat?.topBrand
                          ? `${selected.heat.topBrand.mentions}회 / ${selected.heat.topBrand.trials}회 답변 · AI ${selected.heat.topBrand.models}곳`
                          : "-"}
                      </span>
                    </div>
                    <div className="region-stat">
                      <span className="region-stat-label">AI 첫 추천 일치도</span>
                      <b className="region-stat-big">
                        {selected.heat?.agreement?.ratio !== null &&
                        selected.heat?.agreement?.ratio !== undefined
                          ? `${Math.round(selected.heat.agreement.ratio * 100)}%`
                          : "-"}
                      </b>
                      <span className="region-stat-sub">
                        {selected.heat?.agreement?.leaderName
                          ? `${selected.heat.agreement.leaderName} · AI ${selected.heat.agreement.leaderModels}/${selected.heat.agreement.modelsWithEntities}곳`
                          : `첫 추천 ${selected.heat?.agreement?.branches ?? "-"}갈래로 갈림`}
                      </span>
                    </div>
                    <div className="region-stat">
                      <span className="region-stat-label">4주 브랜드 언급 총횟수</span>
                      <b className="region-stat-big">
                        {selected.heat ? `${selected.heat.totalMentions}회` : "-"}
                      </b>
                      <span className="region-stat-sub">
                        {selected.heat
                          ? `브랜드 ${selected.heat.distinctBrands}곳이 불림 · 24회 답변 합산`
                          : "-"}
                      </span>
                    </div>
                  </div>

                  <div className="q-head">
                    <p className="eyebrow">
                      지역 질문 · 방법론 {selected.question?.methodologyVersion}
                    </p>
                    <p className="region-question">{selected.question?.text}</p>
                  </div>

                  <div className="answer-grid region-answer-grid">
                    {selected.models.map((model) => (
                      <AnswerCard key={model.modelId} model={model} />
                    ))}
                  </div>
                  <p className="table-note" style={{ marginTop: 12 }}>
                    지역 질문에는 전국 질문과 별도의 지역 브랜드가 나오며, AI 6곳 패널은 전국과
                    같습니다. 답변과 인용 도메인은 GenRank.com 지역 인덱스에서 그대로 가져왔고, 4주
                    언급 횟수는 AI 6곳 × 4주 = 24회 답변에서 센 값입니다.
                  </p>
                </div>
              ) : (
                <div className="card region-detail">
                  <p className="empty-text">
                    {selected.note || "이 지역 자료를 불러오지 못했습니다."}
                  </p>
                </div>
              )
            ) : null}
          </div>
        </>
      ) : null}
    </section>
  );
}

// ── 푸터: 출처·권리·라이선스 표기 ──────────────────────────────────────────

export function SiteFooter({ weekStart, methodologyVersion }) {
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer-top">
          <div className="footer-brand">
            <BrandMark className="brand-mark" />
            <div>
              <b>{SERVICE_NAME}</b>
              <span>
                {SERVICE_TAGLINE} · GenRank 공모전 개발 트랙 참가번호 {PARTICIPANT_NO}
              </span>
            </div>
          </div>
          <span className="source-pill">출처: GenRank.com</span>
        </div>

        <p className="footer-source">
          <b>출처: GenRank.com</b> · 데이터: GenRank API v2 (Powered by GenRank,{" "}
          <a href={GENRANK_URL} target="_blank" rel="noreferrer noopener">
            www.genrank.com
          </a>
          ) · 측정 주 {weekStart || "-"}
          {methodologyVersion ? ` · 방법론 ${methodologyVersion}` : ""}
        </p>

        <div className="footer-notes">
          <p>
            <b>데이터 권리</b>
            GenRank API v2 데이터의 원천 권리는 GenRank.com에 있습니다. 이 서비스는 출처를 밝히고
            소비자 판독에 필요한 범위의 순위·인용·지역 비교만 보여 주며, GenRank.com 지수 전체를
            다시 배포하지 않습니다. AI 순위는 제품 품질이나 판매 순위가 아니며, GenRank.com이 특정
            브랜드를 보증한다는 뜻이 아닙니다.
          </p>
          <p>
            <b>코드 라이선스</b>
            MIT License · Copyright (c) 2026 Kind-KS ·{" "}
            <a href={`${REPO_URL}/blob/main/LICENSE`} target="_blank" rel="noreferrer noopener">
              LICENSE
            </a>{" "}
            ·{" "}
            <a href={REPO_URL} target="_blank" rel="noreferrer noopener">
              GitHub 저장소
            </a>
          </p>
          <p>
            <b>디자인·색상 참고</b>
            화면 구성·타이포·여백은 Toss Design System 시각 원칙(Ilbie/Toss-Design-Skill)을
            참고했습니다. 색상 팔레트는 단국대학교 디자인 표준 편람 Basic System 103(전용색상,
            Pantone 661 C 중심)을 CSS 변수로 옮겼습니다. 단국대학교 로고·캐릭터 등 공식 자산은
            사용하지 않았습니다.
          </p>
          <p>
            <b>지도 경계</b>
            지역 히트맵의 대한민국 시도 경계는 Natural Earth 1:10m Admin 1 – States,
            Provinces(퍼블릭 도메인)를 단순화해 직접 그렸습니다. 울릉도·독도·백령도 등 먼 섬은
            생략했습니다.{" "}
            <a href={KOREA_MAP.attributionUrl} target="_blank" rel="noreferrer noopener">
              naturalearthdata.com
            </a>
          </p>
          <p>
            <b>오픈소스</b>
            Next.js (MIT License) · React (MIT License) · Pretendard 글꼴 (SIL Open Font License
            1.1)
          </p>
        </div>
      </div>
    </footer>
  );
}

