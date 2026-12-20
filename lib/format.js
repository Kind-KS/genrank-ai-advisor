export function fmtInt(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "-";
  return new Intl.NumberFormat("ko-KR").format(Number(value));
}

export function fmtScore(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "-";
  return Number(value).toFixed(1);
}

export function fmtPct(ratio) {
  if (ratio === null || ratio === undefined || Number.isNaN(Number(ratio))) return "-";
  return `${Math.round(Number(ratio) * 100)}%`;
}

export function fmtRankWeek(weekStart) {
  if (!weekStart) return "-";
  return `${weekStart} 주`;
}

export function deltaLabel(delta) {
  if (delta === null || delta === undefined) return "신규";
  if (delta > 0) return `▲${delta}`;
  if (delta < 0) return `▼${Math.abs(delta)}`;
  return "–";
}

export function deltaClass(delta) {
  if (delta === null || delta === undefined) return "delta delta-new";
  if (delta > 0) return "delta delta-up";
  if (delta < 0) return "delta delta-down";
  return "delta delta-flat";
}

export function eulReul(word) {
  const text = String(word || "").trim();
  if (!text) return text;
  const last = text[text.length - 1];
  const code = last.charCodeAt(0);
  let batchim = false;
  if (code >= 0xac00 && code <= 0xd7a3) batchim = (code - 0xac00) % 28 !== 0;
  else if (/[a-zA-Z]$/.test(last)) batchim = !/[aeiouyAEIOUY]$/.test(last);
  return `${text}${batchim ? "을" : "를"}`;
}
