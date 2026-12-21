"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MODEL_COLORS } from "@/lib/config.js";
import { buildAssociationNetwork } from "@/lib/analyze.js";

// ── 레이아웃 상수 ────────────────────────────────────────────────────────────
// 데스크톱: AI 6곳(왼쪽 열) ↔ 대상 8곳(오른쪽 열) 가로형.
// 모바일: AI 6곳(위 2열×3줄) ↔ 대상 8곳(아래 2열×4줄) 세로형 — 글씨가 작아지지 않게
// viewBox 비율을 세로로 바꾸고, 노드 라벨을 두 줄까지 접어 줄바꿈합니다.
const WIDE = { width: 900, height: 560 };
const COMPACT = { width: 360, height: 590 };
const COMPACT_BREAKPOINT = "(max-width: 760px)";

const BRAND_RANK_COLORS = ["#003594", "#0072CE", "#0072CE"];

function pct1(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "-";
  const text = (Number(value) * 100).toFixed(1);
  return `${text.endsWith(".0") ? text.slice(0, -2) : text}%`;
}

// ── 라벨 줄바꿈(글자 폭을 em 단위로 어림) ────────────────────────────────────

function charEm(ch) {
  const code = ch.charCodeAt(0);
  if (code >= 0x2e80) return 1; // 한글·한자·전각
  if (ch === " ") return 0.32;
  if (/[.,:;'"!|()[\]]/.test(ch)) return 0.34;
  if (ch === "&" || ch === "@" || ch === "#" || ch === "%") return 0.82;
  if (/[MW]/.test(ch)) return 0.86;
  if (/[A-Z]/.test(ch)) return 0.66;
  if (/[0-9]/.test(ch)) return 0.58;
  if (/[ilIjft]/.test(ch)) return 0.3;
  return 0.56;
}

function textEm(text) {
  let sum = 0;
  for (const ch of String(text)) sum += charEm(ch);
  return sum;
}

function truncateEm(text, maxEm) {
  let sum = 0;
  let out = "";
  for (const ch of text) {
    const w = charEm(ch);
    if (sum + w > maxEm - 0.5) return `${out.trimEnd()}…`;
    out += ch;
    sum += w;
  }
  return out;
}

export function wrapNodeLabel(text, maxEm, maxLines = 2) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [""];
  if (textEm(clean) <= maxEm) return [clean];
  const words = clean.split(" ");
  const lines = [];
  let cur = "";
  for (const word of words) {
    const candidate = cur ? `${cur} ${word}` : word;
    if (textEm(candidate) <= maxEm) {
      cur = candidate;
      continue;
    }
    if (cur) {
      lines.push(cur);
      cur = "";
    }
    let chunk = "";
    for (const ch of word) {
      if (textEm(chunk + ch) > maxEm) {
        lines.push(chunk);
        chunk = "";
      }
      chunk += ch;
    }
    cur = chunk;
  }
  if (cur) lines.push(cur);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines - 1);
  kept.push(truncateEm(lines.slice(maxLines - 1).join(" "), maxEm));
  return kept;
}

// ── 순수 레이아웃 계산 ───────────────────────────────────────────────────────

function targetFill(target, mode) {
  if (mode === "citation") return `var(--type-${target.type || "other"})`;
  if (target.rank === 1) return BRAND_RANK_COLORS[0];
  if (target.rank && target.rank <= 3) return BRAND_RANK_COLORS[1];
  return "#69B3E7";
}

function buildNetworkLayout({ compact, mode, network }) {
  const side = mode === "brand" ? network.brand : network.citation;
  const targets = side.targets || [];
  const targetWeight = (t) => (mode === "brand" ? t.totalMentions || 0 : t.responses || 0);
  const maxWeight = Math.max(1, ...targets.map(targetWeight));
  const radiusFor = (target) => {
    const ratio = Math.sqrt(targetWeight(target) / maxWeight);
    return (compact ? 11 : 11) + (compact ? 6 : 7) * ratio;
  };

  const nodes = [];
  if (compact) {
    const modelCols = [92, 268];
    network.models.forEach((model, index) => {
      nodes.push({
        id: model.id,
        kind: "model",
        modelId: model.id,
        name: model.name,
        provider: model.provider,
        x: modelCols[index % 2],
        y: 42 + Math.floor(index / 2) * 74,
        r: 14,
      });
    });
    const targetCols = [88, 272];
    targets.forEach((target, index) => {
      nodes.push({
        ...target,
        kind: "target",
        x: targetCols[index % 2],
        y: 300 + Math.floor(index / 2) * 72,
        r: Math.round(radiusFor(target) * 10) / 10,
      });
    });
  } else {
    network.models.forEach((model, index) => {
      nodes.push({
        id: model.id,
        kind: "model",
        modelId: model.id,
        name: model.name,
        provider: model.provider,
        x: 190,
        y: 52 + index * 91,
        r: 15,
      });
    });
    const count = targets.length;
    const gap = count > 1 ? 480 / (count - 1) : 0;
    targets.forEach((target, index) => {
      nodes.push({
        ...target,
        kind: "target",
        x: 690,
        y: count > 1 ? 40 + index * gap : 280,
        r: Math.round(radiusFor(target) * 10) / 10,
      });
    });
  }
  return { ...(compact ? COMPACT : WIDE), compact, nodes, targets, side };
}

function edgePath(from, to, compact) {
  if (from.kind === "target" && to.kind === "model") [from, to] = [to, from];
  if (compact) {
    const dy = Math.max(28, (to.y - from.y) * 0.46);
    return `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} C ${from.x.toFixed(1)} ${(from.y + dy).toFixed(1)}, ${to.x.toFixed(1)} ${(to.y - dy).toFixed(1)}, ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
  }
  const fromLeft = from.x <= to.x ? from : to;
  const toRight = from.x <= to.x ? to : from;
  const dx = Math.max(30, (toRight.x - fromLeft.x) * 0.46);
  return `M ${fromLeft.x.toFixed(1)} ${fromLeft.y.toFixed(1)} C ${(fromLeft.x + dx).toFixed(1)} ${fromLeft.y.toFixed(1)}, ${(toRight.x - dx).toFixed(1)} ${toRight.y.toFixed(1)}, ${toRight.x.toFixed(1)} ${toRight.y.toFixed(1)}`;
}

// ── 그래프(SVG) ──────────────────────────────────────────────────────────────

function AssociationGraph({
  layout,
  mode,
  activeId,
  pinnedId,
  draggingId,
  overrides,
  svgRef,
  onNodeHover,
  onNodeDragStart,
  onNodeDragMove,
  onNodeDragEnd,
  onNodeKeyToggle,
}) {
  const { compact, side, width, height, nodes } = layout;

  const resolved = useMemo(() => {
    const map = new Map();
    for (const node of nodes) {
      const over = overrides[node.id];
      map.set(node.id, over ? { ...node, x: over.x, y: over.y } : node);
    }
    return map;
  }, [nodes, overrides]);

  const neighborIds = useMemo(() => {
    const set = new Set();
    if (!activeId) return set;
    for (const edge of side.edges) {
      if (edge.source === activeId) set.add(edge.target);
      else if (edge.target === activeId) set.add(edge.source);
    }
    return set;
  }, [activeId, side.edges]);

  const connectedEdgeIds = useMemo(() => {
    const set = new Set();
    if (!activeId) return set;
    for (const edge of side.edges) {
      if (edge.source === activeId || edge.target === activeId) set.add(edge.id);
    }
    return set;
  }, [activeId, side.edges]);

  const edgeViews = useMemo(() => {
    const views = [];
    for (const edge of side.edges) {
      const from = resolved.get(edge.source);
      const to = resolved.get(edge.target);
      if (!from || !to) continue;
      const isConnected = Boolean(activeId) && connectedEdgeIds.has(edge.id);
      const isDim = Boolean(activeId) && !isConnected;
      const weight = edge.weight || 0;
      const baseWidth = (edge.isTop ? 1.4 : 0.7) + weight * (edge.isTop ? 7 : 6);
      views.push({
        edge,
        d: edgePath(from, to, compact),
        isConnected,
        isDim,
        strokeWidth: isConnected ? baseWidth + 0.9 : baseWidth,
        opacity: isDim ? 0.05 : isConnected ? 0.96 : edge.isTop ? 0.9 : 0.1 + weight * 0.5,
        color: MODEL_COLORS[edge.source] || "var(--gray-8)",
        order: isConnected ? 2 : edge.isTop ? 1 : 0,
      });
    }
    views.sort((a, b) => a.order - b.order);
    return views;
  }, [side.edges, resolved, compact, activeId, connectedEdgeIds]);

  const labelFont = compact ? 13.5 : 15;
  const maxEm = compact ? 11.6 : 10.4;

  return (
    <svg
      ref={svgRef}
      className={`assoc-svg${compact ? " is-compact" : ""}${draggingId ? " is-dragging" : ""}`}
      viewBox={`0 0 ${width} ${height}`}
      role="group"
      aria-label={
        mode === "brand"
          ? "AI 6곳과 상위 브랜드 8곳이 언급 비율로 이어진 연관분석 네트워크 그래프"
          : "AI 6곳과 상위 인용 도메인 8곳이 인용 비율로 이어진 연관분석 네트워크 그래프"
      }
      data-layout={compact ? "compact" : "wide"}
    >
      <g className="assoc-edges" aria-hidden="true">
        {edgeViews.map((view) => (
          <path
            key={view.edge.id}
            className={`assoc-edge${view.edge.isTop ? " is-top" : ""}${view.isConnected ? " is-active" : ""}${view.isDim ? " is-dim" : ""}`}
            data-edge-id={view.edge.id}
            data-top={view.edge.isTop ? "1" : "0"}
            d={view.d}
            style={{
              stroke: view.edge.isTop ? undefined : view.color,
              strokeWidth: view.strokeWidth,
              opacity: view.opacity,
            }}
          />
        ))}
      </g>

      <g className="assoc-nodes">
        {nodes.map((base) => {
          const node = resolved.get(base.id);
          const isActive = activeId === node.id;
          const isNeighbor = neighborIds.has(node.id);
          const isPinned = pinnedId === node.id;
          const isDim = Boolean(activeId) && !isActive && !isNeighbor;
          const isDragging = draggingId === node.id;
          const lines = wrapNodeLabel(node.name, maxEm, 2);
          const labelW = Math.max(...lines.map((line) => textEm(line))) * labelFont;
          const fill = node.kind === "model" ? MODEL_COLORS[node.modelId] || "var(--gray-8)" : targetFill(node, mode);
          const labelX = compact ? 0 : node.kind === "model" ? -(node.r + 12) : node.r + 12;
          const labelAnchor = compact ? "middle" : node.kind === "model" ? "end" : "start";
          const firstY = compact
            ? node.r + (lines.length > 1 ? 15 : 18)
            : lines.length > 1
              ? -3
              : 5;
          const lineHeight = compact ? 15.5 : 16;
          // 투명한 터치 영역: 원과 라벨을 함께 덮어 손가락으로도 누르기 쉽게 합니다.
          let hit;
          if (compact) {
            const half = Math.max(labelW / 2 + 4, node.r + 6);
            hit = {
              x: -half,
              y: -(node.r + 5),
              width: half * 2,
              height: node.r + 5 + firstY + (lines.length - 1) * lineHeight + 5,
            };
          } else {
            // 데스크톱에서도 터치 영역이 36~44px 이상 되도록 최소 56×48 viewBox 단위를 보장합니다.
            const half = 24;
            let left = node.kind === "model" ? labelX - labelW - 4 : -(node.r + 6);
            let right = node.kind === "model" ? node.r + 6 : labelX + labelW + 4;
            if (right - left < 56) {
              if (node.kind === "model") left = right - 56;
              else right = left + 56;
            }
            hit = { x: left, y: -half, width: right - left, height: half * 2 };
          }
          const strongLabel =
            node.kind === "target" ? (mode === "brand" ? node.rank === 1 : true) : false;
          const ariaKind =
            node.kind === "model" ? "AI" : mode === "brand" ? "브랜드" : "인용 출처";

          return (
            <g
              key={node.id}
              className={`assoc-node ${node.kind === "model" ? "assoc-node-model" : "assoc-node-target"}${isActive ? " is-active" : ""}${isNeighbor ? " is-neighbor" : ""}${isPinned ? " is-pinned" : ""}${isDim ? " is-dim" : ""}${isDragging ? " is-dragging" : ""}`}
              data-node-id={node.id}
              data-node-kind={node.kind}
              transform={`translate(${node.x.toFixed(1)}, ${node.y.toFixed(1)})`}
              style={{ opacity: isDim ? 0.26 : 1 }}
              role="button"
              tabIndex={0}
              aria-pressed={isPinned}
              aria-label={`${node.name}, ${ariaKind}${mode === "brand" && node.kind === "target" && node.rank ? ` ${node.rank}위` : ""}`}
              onPointerDown={(event) => onNodeDragStart(node, event)}
              onPointerMove={(event) => onNodeDragMove(event)}
              onPointerUp={(event) => onNodeDragEnd(node, event)}
              onPointerCancel={(event) => onNodeDragEnd(node, event, true)}
              onPointerEnter={(event) => {
                if (event.pointerType === "mouse") onNodeHover(node.id);
              }}
              onPointerLeave={(event) => {
                if (event.pointerType === "mouse") onNodeHover(null, node.id);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onNodeKeyToggle(node.id);
                }
              }}
            >
              <title>
                {node.kind === "model"
                  ? `${node.name}${node.provider ? ` (${node.provider})` : ""}`
                  : mode === "brand"
                    ? `${node.name}${node.rank ? ` · 주간 ${node.rank}위` : ""}`
                    : `${node.name} · ${node.label || "기타"}`}
              </title>
              <rect
                className="assoc-node-hit"
                x={hit.x}
                y={hit.y}
                width={hit.width}
                height={hit.height}
                rx={12}
              />
              <circle className="assoc-node-ring" r={node.r + 5} />
              <circle className="assoc-node-circle" r={node.r} style={{ fill }} />
              {node.kind === "target" ? (
                <circle className="assoc-node-dot" r={Math.max(2.4, node.r * 0.26)} />
              ) : null}
              <text
                className={`assoc-node-label${strongLabel ? " is-strong" : ""}`}
                x={labelX}
                y={firstY}
                textAnchor={labelAnchor}
                fontSize={labelFont}
              >
                {lines.map((line, index) => (
                  <tspan key={`${line}-${index}`} x={labelX} dy={index === 0 ? 0 : lineHeight}>
                    {line}
                  </tspan>
                ))}
              </text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}

// ── 연결 상세 패널 ───────────────────────────────────────────────────────────

function ModelDot({ color }) {
  return <i className="assoc-row-dot" style={{ background: color }} aria-hidden="true" />;
}

function ShareBar({ share, maxShare, isTop }) {
  const width = maxShare > 0 ? Math.max(3, Math.min(100, (share / maxShare) * 100)) : 0;
  return (
    <div className="assoc-bar" aria-hidden="true">
      <span className={isTop ? "is-top" : ""} style={{ width: `${width.toFixed(1)}%` }} />
    </div>
  );
}

function rankBadge(edge, topCount) {
  if (!edge.isTop) return null;
  return <span className="assoc-badge">{topCount > 1 ? "공동 1위" : "1위"}</span>;
}

function AssociationPanel({ mode, network, activeId, pinnedId, onClear }) {
  const side = mode === "brand" ? network.brand : network.citation;
  const modelsById = useMemo(
    () => new Map(network.models.map((model) => [model.id, model])),
    [network.models]
  );
  const targetsById = useMemo(
    () => new Map(side.targets.map((target) => [target.id, target])),
    [side.targets]
  );

  const activeModel = modelsById.get(activeId) || null;
  const activeTarget = targetsById.get(activeId) || null;
  // AI 한 곳이 1위로 꼽은 상대가 몇 곳인지 — 대상 노드 상세에서도 "공동 1위"를
  // AI 기준으로 세야 정확합니다.
  const topCountByModel = new Map();
  for (const edge of side.edges) {
    if (!edge.isTop) continue;
    topCountByModel.set(edge.source, (topCountByModel.get(edge.source) || 0) + 1);
  }

  let eyebrow = "연결 상세";
  let title = mode === "brand" ? "AI별 1위 추천" : "AI별 최다 인용 출처";
  let sub = null;
  let rows = null;

  if (activeModel) {
    eyebrow = `AI · ${activeModel.provider || "AI"}`;
    title = activeModel.name;
    const mine = side.edges
      .filter((edge) => edge.source === activeModel.id)
      .sort((a, b) => a.order - b.order || b.weight - a.weight);
    const topCount = mine.filter((edge) => edge.isTop).length;
    const maxShare = Math.max(0.0001, ...mine.map((edge) => edge.weight));
    sub =
      mode === "brand"
        ? `최근 4주 답변에서 이 화면의 상위 브랜드 ${side.targets.length}곳 중 ${mine.length}곳을 불렀습니다. ${topCount > 1 ? "1위가 여러 곳이면 공동 1위로 적었습니다." : ""}`.trim()
        : `측정 주 ${side.weekStart || "-"} 답변에서 이 화면의 상위 도메인 ${side.targets.length}곳 중 ${mine.length}곳을 인용했습니다.`;
    rows = mine.map((edge) => {
      const target = targetsById.get(edge.target);
      return {
        key: edge.id,
        color: target ? targetFill(target, mode) : "var(--gray-8)",
        main: `${activeModel.name} → ${target?.name || edge.targetName}`,
        meta:
          mode === "brand"
            ? `${pct1(edge.weight)} · ${edge.mentions}/${edge.trials}회 답변`
            : `${pct1(edge.weight)} · ${edge.responses}/${edge.answers}답변`,
        share: edge.weight,
        maxShare,
        isTop: edge.isTop,
        topCount,
      };
    });
  } else if (activeTarget) {
    eyebrow =
      mode === "brand"
        ? `브랜드${activeTarget.rank ? ` · 주간 ${activeTarget.rank}위` : ""}`
        : `인용 출처 · ${activeTarget.label}`;
    title = activeTarget.name;
    const mine = side.edges
      .filter((edge) => edge.target === activeTarget.id)
      .sort((a, b) => b.weight - a.weight || a.order - b.order);
    const maxShare = Math.max(0.0001, ...mine.map((edge) => edge.weight));
    sub =
      mode === "brand"
        ? `이 브랜드를 부른 AI ${mine.length}곳을 4주 언급 비율 순으로 적었습니다.`
        : `인용 답변 ${activeTarget.responses}건 · 질문 ${activeTarget.questions}개. 이 도메인을 인용한 AI ${mine.length}곳입니다.`;
    rows = mine.map((edge) => {
      const model = modelsById.get(edge.source);
      return {
        key: edge.id,
        color: MODEL_COLORS[edge.source] || "var(--gray-8)",
        main: `${model?.name || edge.source} → ${activeTarget.name}`,
        meta:
          mode === "brand"
            ? `${pct1(edge.weight)} · ${edge.mentions}/${edge.trials}회 답변`
            : `${pct1(edge.weight)} · ${edge.responses}/${edge.answers}답변`,
        share: edge.weight,
        maxShare,
        isTop: edge.isTop,
        topCount: topCountByModel.get(edge.source) || 1,
      };
    });
  } else {
    sub = "노드를 누르거나 마우스를 올리면 이어진 상대만 남기고 수치를 여기에 보여 드립니다. 노드를 끌어 옮길 수도 있습니다.";
    rows = network.models.map((model) => {
      const tops = side.edges.filter((edge) => edge.source === model.id && edge.isTop);
      const topCount = tops.length;
      const maxShare = Math.max(0.0001, ...tops.map((edge) => edge.weight));
      return {
        key: `overview-${model.id}`,
        color: MODEL_COLORS[model.id] || "var(--gray-8)",
        main: tops.length
          ? `${model.name} → ${tops.map((edge) => edge.targetName).join(" · ")}`
          : `${model.name} → ${mode === "brand" ? "표시된 브랜드 없음" : "표시된 도메인 중 인용 없음"}`,
        meta: tops.length
          ? mode === "brand"
            ? `${pct1(tops[0].weight)} · ${topCount > 1 ? "공동 1위" : "1위"}`
            : `${tops[0].responses}/${tops[0].answers}답변 · ${pct1(tops[0].weight)}`
          : null,
        share: tops.length ? tops[0].weight : 0,
        maxShare,
        isTop: tops.length > 0,
        topCount,
      };
    });
  }

  const list = rows;

  return (
    <>
      <div className="assoc-panel-head">
        <div>
          <p className="eyebrow">{eyebrow}</p>
          <h3 className="assoc-panel-title">{title}</h3>
        </div>
        {pinnedId ? (
          <button type="button" className="assoc-clear" onClick={onClear}>
            전체 보기
          </button>
        ) : null}
      </div>
      {sub ? <p className="assoc-panel-sub">{sub}</p> : null}

      {list.length ? (
        <ul className="assoc-list">
          {list.map((row) => (
            <li key={row.key} className={`assoc-row${row.isTop ? " is-top" : ""}`}>
              <p className="assoc-row-main">
                <ModelDot color={row.color} />
                <span>{row.main}</span>
                {rankBadge(row, row.topCount)}
              </p>
              {row.meta ? <p className="assoc-row-meta">{row.meta}</p> : null}
              {row.share > 0 ? (
                <ShareBar share={row.share} maxShare={row.maxShare} isTop={row.isTop} />
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty-text assoc-empty">
          {activeModel
            ? "이 화면에 그린 곳 중 이 AI가 가리킨 곳은 없습니다."
            : "이 화면에 그린 곳 중 이곳을 가리킨 AI는 없습니다."}
        </p>
      )}

      {activeTarget && mode === "brand" && activeTarget.entityUrl ? (
        <p className="assoc-panel-foot">
          <a href={activeTarget.entityUrl} target="_blank" rel="noreferrer noopener">
            GenRank.com에서 {activeTarget.name} 보기 ↗
          </a>
        </p>
      ) : null}
    </>
  );
}

// ── 섹션: 탭 + 차트 + 패널 ──────────────────────────────────────────────────

export default function AssociationSection({ data }) {
  const network = useMemo(() => buildAssociationNetwork(data), [data]);
  const [mode, setMode] = useState("brand");
  const [compact, setCompact] = useState(
    () => typeof window !== "undefined" && window.matchMedia(COMPACT_BREAKPOINT).matches
  );
  const [pinnedId, setPinnedId] = useState(null);
  const [hoverId, setHoverId] = useState(null);
  const [overrides, setOverrides] = useState({});
  const [draggingId, setDraggingId] = useState(null);
  const svgRef = useRef(null);
  const dragRef = useRef(null);

  useEffect(() => {
    const mq = window.matchMedia(COMPACT_BREAKPOINT);
    const apply = () => setCompact(mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, []);

  // 카테고리·모드·화면 크기가 바뀌면 선택과 노드 위치를 처음 상태로 돌립니다.
  useEffect(() => {
    setPinnedId(null);
    setHoverId(null);
    setOverrides({});
    setDraggingId(null);
    dragRef.current = null;
  }, [data, mode, compact]);

  const layout = useMemo(
    () => buildNetworkLayout({ compact, mode, network }),
    [compact, mode, network]
  );

  const side = layout.side;
  const activeId = hoverId || draggingId || pinnedId;

  const switchMode = (next) => {
    if (next === mode) return;
    setMode(next);
  };

  const togglePin = (id) => {
    setPinnedId((cur) => (cur === id ? null : id));
    setHoverId(null);
  };

  const clientToViewBox = (clientX, clientY) => {
    const svg = svgRef.current;
    const rect = svg?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * layout.width,
      y: ((clientY - rect.top) / rect.height) * layout.height,
    };
  };

  const handleDragStart = (node, event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const pt = clientToViewBox(event.clientX, event.clientY);
    if (!pt) return;
    event.stopPropagation();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      /* pointer capture is best-effort */
    }
    dragRef.current = {
      id: node.id,
      pointerId: event.pointerId,
      startX: pt.x,
      startY: pt.y,
      offsetX: node.x - pt.x,
      offsetY: node.y - pt.y,
      moved: false,
    };
    setHoverId(null);
    setDraggingId(node.id);
  };

  const handleDragMove = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const pt = clientToViewBox(event.clientX, event.clientY);
    if (!pt) return;
    if (!drag.moved) {
      const distance = Math.hypot(pt.x - drag.startX, pt.y - drag.startY);
      if (distance < 5) return;
      drag.moved = true;
    }
    const pad = compact ? 22 : 26;
    setOverrides((prev) => ({
      ...prev,
      [drag.id]: {
        x: Math.min(layout.width - pad, Math.max(pad, pt.x + drag.offsetX)),
        y: Math.min(layout.height - pad, Math.max(pad, pt.y + drag.offsetY)),
      },
    }));
  };

  const handleDragEnd = (node, event, cancelled = false) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== node.id || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDraggingId(null);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      /* release is best-effort */
    }
    if (!drag.moved && !cancelled) togglePin(node.id);
  };

  const handleHover = (id, previousId = null) => {
    setHoverId((cur) => {
      if (id) return id;
      return previousId && cur && cur !== previousId ? cur : null;
    });
  };

  const citationAvailable = network.citation.available;
  const hasMovedNodes = Object.keys(overrides).length > 0;
  const usedTypes = [];
  if (mode === "citation") {
    for (const target of side.targets) {
      if (!usedTypes.some((item) => item.type === target.type)) {
        usedTypes.push({ type: target.type, label: target.label });
      }
    }
  }

  return (
    <section className="section" id="network" data-mode={mode} data-layout={compact ? "compact" : "wide"}>
      <div className="section-head">
        <p className="eyebrow">연관분석 네트워크</p>
        <h2>AI 6곳은 누구와 어떻게 이어져 있나</h2>
        <p className="section-sub">
          AI와 브랜드, AI와 인용 출처를 선으로 이은 그래프입니다. 선이 굵고 진할수록 그 AI가 자주
          불렀거나 자주 인용한 곳이라는 뜻이고, 노란 선은 AI마다 1번으로 꼽은 상대입니다. 노드를
          누르거나 마우스를 올리면 이어진 곳만 남기고 수치를 옆 패널(모바일에서는 차트 아래)에
          띄웁니다.
        </p>
      </div>

      <div className="assoc-tabs" role="tablist" aria-label="연관분석 네트워크 보기 선택">
        <button
          type="button"
          role="tab"
          data-mode="brand"
          aria-selected={mode === "brand"}
          onClick={() => switchMode("brand")}
        >
          AI ↔ 브랜드 추천
        </button>
        <button
          type="button"
          role="tab"
          data-mode="citation"
          aria-selected={mode === "citation"}
          onClick={() => switchMode("citation")}
        >
          AI ↔ 인용 출처
        </button>
      </div>

      {mode === "citation" && !citationAvailable ? (
        <div className="card" role="tabpanel">
          <p className="empty-text">
            이번에 인용 출처 자료를 불러오지 못했습니다. 「AI ↔ 브랜드 추천」 탭에서는 브랜드
            네트워크를 계속 볼 수 있습니다.
          </p>
        </div>
      ) : (
        <div className="assoc-layout" role="tabpanel">
          <div className="card assoc-chart-card">
            <AssociationGraph
              layout={layout}
              mode={mode}
              activeId={activeId}
              pinnedId={pinnedId}
              draggingId={draggingId}
              overrides={overrides}
              svgRef={svgRef}
              onNodeHover={handleHover}
              onNodeDragStart={handleDragStart}
              onNodeDragMove={handleDragMove}
              onNodeDragEnd={handleDragEnd}
              onNodeKeyToggle={togglePin}
            />

            <div className="assoc-legend" aria-label="그래프 범례">
              {mode === "brand" ? (
                <>
                  <span className="assoc-legend-item">
                    <i className="assoc-legend-line is-thin" />
                    가는 선 · 덜 언급
                  </span>
                  <span className="assoc-legend-item">
                    <i className="assoc-legend-line is-thick" />
                    굵은 선 · 자주 언급
                  </span>
                  <span className="assoc-legend-item">
                    <i className="assoc-legend-line is-top" />
                    노란 선 · 각 AI의 1위 추천
                  </span>
                  <span className="assoc-legend-item">
                    <i className="assoc-legend-dot is-brand" />
                    브랜드 노드(진할수록 상위 순위)
                  </span>
                </>
              ) : (
                <>
                  <span className="assoc-legend-item">
                    <i className="assoc-legend-line is-top" />
                    노란 선 · 이 화면에서 가장 많이 인용
                  </span>
                  {usedTypes.map((item) => (
                    <span className="assoc-legend-item" key={item.type}>
                      <i
                        className="assoc-legend-dot"
                        style={{ background: `var(--type-${item.type})` }}
                      />
                      {item.label}
                    </span>
                  ))}
                </>
              )}
              {hasMovedNodes ? (
                <button
                  type="button"
                  className="assoc-reset"
                  onClick={() => setOverrides({})}
                >
                  노드 자리 되돌리기
                </button>
              ) : null}
            </div>

            <p className="assoc-note">
              {mode === "brand" ? (
                <>
                  선 굵기와 진하기는 최근 4주({network.brand.window?.from_week || "-"}~
                  {network.brand.window?.to_week || "-"}) 답변에서 그 AI가 그 브랜드를 언급한
                  비율(언급 횟수 ÷ 답변 수)입니다. 언급이 한 번도 없는 짝은 선을 긋지 않았고,
                  브랜드는 주간 순위 상위 {side.targets.length}곳만 그렸습니다. 노드를 끌어 옮기고,
                  한 번 누르면 고정되어 「전체 보기」로 풀립니다.
                </>
              ) : (
                <>
                  선 굵기와 진하기는 측정 주 {side.weekStart || "-"} 답변 중 그 AI가 그 도메인을
                  인용한 비율(인용 답변 ÷ 답변)입니다. 도메인은 인용 답변 수 상위{" "}
                  {side.targets.length}곳이며, 노드 색은 GenRank.com의 출처 유형입니다. 노드를 끌어
                  옮기고, 한 번 누르면 고정되어 「전체 보기」로 풀립니다.
                </>
              )}
            </p>
          </div>

          <aside className="card assoc-panel" aria-live="polite" aria-atomic="true">
            <AssociationPanel
              mode={mode}
              network={network}
              activeId={activeId}
              pinnedId={pinnedId}
              onClear={() => {
                setPinnedId(null);
                setHoverId(null);
              }}
            />
          </aside>
        </div>
      )}
    </section>
  );
}
