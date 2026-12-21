// Regional heatmap metrics and color scale for the 대한민국 지역 지도.
// Colors follow Dankook University Basic System 103 blues
// (#B9D9EB → #69B3E7 → #0072CE → #003594); Cool Gray #E5E7EB marks regions this
// screen does not load. Pure functions only, so the scale can be unit tested.

export const HEAT_COLORS = ["#B9D9EB", "#69B3E7", "#0072CE", "#003594"];
export const HEAT_INACTIVE_COLOR = "#E5E7EB";

function toPercent(ratio) {
  if (ratio === null || ratio === undefined || Number.isNaN(Number(ratio))) return null;
  return Math.round(Number(ratio) * 100);
}

export const HEAT_METRICS = [
  {
    id: "topMentions",
    label: "1위 브랜드 언급 횟수",
    unit: "회",
    help: "최근 4주 지역 질문 답변에서 가장 많이 언급된 브랜드의 총 언급 횟수입니다. AI 6곳 × 4주 = 24회 답변에서 셌습니다.",
    value: (item) => item?.heat?.topBrand?.mentions ?? null,
    format: (value) => `${value}회`,
  },
  {
    id: "agreement",
    label: "AI 첫 추천 일치도",
    unit: "%",
    help: "브랜드를 꼽은 AI 가운데 가장 많은 AI가 같은 곳을 첫 번째로 추천한 비율입니다. 높을수록 첫 추천이 한곳으로 모인 것입니다.",
    value: (item) => toPercent(item?.heat?.agreement?.ratio),
    format: (value) => `${value}%`,
  },
  {
    id: "totalMentions",
    label: "4주 언급 총횟수",
    unit: "회",
    help: "최근 4주 지역 질문 답변에서 모든 브랜드가 불린 횟수를 AI 6곳 모두 합한 값입니다.",
    value: (item) => item?.heat?.totalMentions ?? null,
    format: (value) => `${value}회`,
  },
];

export function getHeatMetric(id) {
  return HEAT_METRICS.find((metric) => metric.id === id) || HEAT_METRICS[0];
}

/**
 * Split the observed value range into four integer-ish steps.
 * @param {number[]} values
 * @returns {{min:number,max:number,cuts:number[],single:boolean}|null}
 */
export function heatScale(values) {
  const nums = (values || []).filter(
    (value) => typeof value === "number" && Number.isFinite(value)
  );
  if (!nums.length) return null;
  const min = Math.min(...nums);
  const max = Math.max(...nums);
  if (min === max) return { min, max, cuts: [min, min, min], single: true };

  const span = max - min;
  const step = span / 4;
  const cutAt = (index) => {
    const raw = min + step * index;
    return Number.isInteger(min) && Number.isInteger(max) ? Math.round(raw) : Math.round(raw * 10) / 10;
  };
  const cuts = [cutAt(1), cutAt(2), cutAt(3)];
  // Keep the cuts strictly increasing and below the maximum so every step exists.
  const gap = Number.isInteger(min) && Number.isInteger(max) ? 1 : 0.1;
  if (cuts[0] <= min) cuts[0] = min + gap;
  for (let i = 1; i < cuts.length; i += 1) {
    if (cuts[i] <= cuts[i - 1]) cuts[i] = cuts[i - 1] + gap;
  }
  if (cuts[2] > max) cuts[2] = max;
  return { min, max, cuts, single: false };
}

/** 0 = lightest … 3 = darkest; null when the region has no value. */
export function heatLevel(value, scale) {
  if (value === null || value === undefined || !Number.isFinite(Number(value)) || !scale) {
    return null;
  }
  if (scale.single) return 2;
  if (value >= scale.cuts[2]) return 3;
  if (value >= scale.cuts[1]) return 2;
  if (value >= scale.cuts[0]) return 1;
  return 0;
}

export function heatColor(level) {
  if (level === null || level === undefined) return HEAT_INACTIVE_COLOR;
  return HEAT_COLORS[Math.min(3, Math.max(0, level))];
}

/** Legend rows (4 color steps with numeric ranges) for the selected metric. */
export function heatLegend(metric, regions) {
  const values = (regions || []).map((item) => metric.value(item));
  const scale = heatScale(values);
  if (!scale) return { scale: null, steps: [] };
  if (scale.single) {
    return {
      scale,
      steps: [{ level: 2, color: HEAT_COLORS[2], label: metric.format(scale.min) }],
    };
  }
  const gap = Number.isInteger(scale.min) && Number.isInteger(scale.max) ? 1 : 0.1;
  const bounds = [scale.min, ...scale.cuts, scale.max];
  const round = (value) =>
    Number.isInteger(scale.min) && Number.isInteger(scale.max)
      ? Math.round(value)
      : Math.round(value * 10) / 10;
  const steps = [0, 1, 2, 3].map((level) => {
    const lower = bounds[level];
    const upper = level === 3 ? bounds[4] : round(bounds[level + 1] - gap);
    return {
      level,
      color: HEAT_COLORS[level],
      label:
        lower === upper
          ? `${lower}${metric.unit}`
          : `${lower}~${upper}${metric.unit}`,
    };
  });
  return { scale, steps };
}
