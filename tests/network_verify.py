#!/usr/bin/env python3
"""연관분석 네트워크 차트 — 실서버 브라우저 검증 (Playwright).

사용법:
  python3 tests/network_verify.py https://genrank-ai-advisor.vercel.app
  # 로컬에서 data/seed.json으로 API를 대신 채워 확인할 때:
  python3 tests/network_verify.py http://127.0.0.1:3000 --seed data/seed.json

검증 항목: 네트워크 렌더링(노드·엣지·1위 강조선), 모드 탭 전환, 호버·클릭·다시 클릭·전체 보기,
노드 드래그, 데스크톱(1280) 가로형·모바일(390) 세로형 레이아웃, 라벨 겹침·넘침 0,
글씨 크기·터치 영역, 콘솔 오류 0. 스크린샷은 downloads/에 저장합니다.
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from urllib.parse import unquote

from playwright.sync_api import sync_playwright

ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
BASE = (ARGS[0] if ARGS else "http://127.0.0.1:3000").rstrip("/")
SEED_PATH = None
if "--seed" in sys.argv:
    SEED_PATH = Path(sys.argv[sys.argv.index("--seed") + 1])
OUT_DIR = Path("/workspace/downloads")
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(Path(__file__).resolve().parent / "shots", exist_ok=True)

checks: list[tuple[str, bool, str]] = []
errors: list[str] = []
seed = json.loads(SEED_PATH.read_text(encoding="utf-8")) if SEED_PATH else None


def check(name: str, ok: bool, detail: str = "") -> None:
    checks.append((name, ok, detail))
    print(("PASS " if ok else "FAIL ") + name + (f"  — {detail}" if detail else ""))


def seed_route(route):
    path = route.request.url.split("://", 1)[1].split("/", 1)[1].split("?")[0]
    parts = [unquote(p) for p in path.split("/")]
    body = None
    if len(parts) >= 3 and parts[1] == "insight":
        body = seed["insights"].get(parts[2])
    elif len(parts) >= 3 and parts[1] == "question":
        body = seed["questions"].get(parts[2])
    elif len(parts) >= 3 and parts[1] == "regional":
        body = seed["regional"].get(parts[2])
    if body is not None:
        route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
    else:
        route.continue_()


AUDIT_JS = r"""
() => {
  const svg = document.querySelector('#network .assoc-svg');
  if (!svg) return { error: 'no svg' };
  const svgBox = svg.getBoundingClientRect();
  const vb = svg.viewBox.baseVal;
  const scale = svgBox.width / vb.width;
  const labels = [...svg.querySelectorAll('.assoc-node-label')].map((el) => {
    const b = el.getBoundingClientRect();
    return { text: el.textContent, x: b.x, y: b.y, right: b.right, bottom: b.bottom };
  });
  const hits = [...svg.querySelectorAll('.assoc-node-hit')].map((el) => el.getBoundingClientRect());
  const circles = [...svg.querySelectorAll('.assoc-node-circle')].map((el) => el.getBoundingClientRect());
  const fonts = [...svg.querySelectorAll('.assoc-node-label')].map((el) => parseFloat(getComputedStyle(el).fontSize) * scale);
  const overlaps = [];
  for (let i = 0; i < labels.length; i += 1) {
    for (let j = i + 1; j < labels.length; j += 1) {
      const a = labels[i], b = labels[j];
      const ox = Math.min(a.right, b.right) - Math.max(a.x, b.x);
      const oy = Math.min(a.bottom, b.bottom) - Math.max(a.y, b.y);
      if (ox > 1.5 && oy > 1.5) overlaps.push(`${a.text} × ${b.text}`);
    }
  }
  const outOfBounds = labels.filter((l) => l.x < svgBox.x - 1 || l.right > svgBox.right + 1 || l.y < svgBox.y - 1 || l.bottom > svgBox.bottom + 1)
    .map((l) => l.text);
  const labelOnCircle = [];
  for (const l of labels) for (const c of circles) {
    const ox = Math.min(l.right, c.right) - Math.max(l.x, c.left);
    const oy = Math.min(l.bottom, c.bottom) - Math.max(l.y, c.top);
    if (ox > 2 && oy > 2) labelOnCircle.push(l.text);
  }
  const card = document.querySelector('#network .assoc-chart-card');
  const svgBox2 = svg.getBoundingClientRect();
  return {
    svgW: Math.round(svgBox2.width), svgH: Math.round(svgBox2.height),
    minFont: Number(Math.min(...fonts).toFixed(2)),
    minHitW: Math.round(Math.min(...hits.map((h) => h.width))),
    minHitH: Math.round(Math.min(...hits.map((h) => h.height))),
    overlaps, outOfBounds, labelOnCircle,
    docWidth: [document.documentElement.scrollWidth, window.innerWidth],
    chartOverflow: [card.scrollWidth, card.clientWidth],
    nodes: svg.querySelectorAll('.assoc-node').length,
    models: svg.querySelectorAll('.assoc-node-model').length,
    targets: svg.querySelectorAll('.assoc-node-target').length,
    edges: svg.querySelectorAll('.assoc-edge').length,
    tops: svg.querySelectorAll('.assoc-edge.is-top').length,
    layout: svg.getAttribute('data-layout'),
  };
}
"""


def audit_checks(page, tag: str, expect_layout: str, mobile: bool = False) -> None:
    res = page.evaluate(AUDIT_JS)
    check(f"{tag} · 네트워크 노드 14개(6+8)", res["nodes"] == 14 and res["models"] == 6 and res["targets"] == 8, str(res["nodes"]))
    check(f"{tag} · 엣지 {res['edges']}개 · 1위 강조선 {res['tops']}개", res["edges"] > 0 and res["tops"] >= 6, f"edges={res['edges']} tops={res['tops']}")
    check(f"{tag} · 레이아웃 {expect_layout}", res["layout"] == expect_layout, str(res["layout"]))
    check(f"{tag} · 라벨 겹침 0", not res["overlaps"], ", ".join(res["overlaps"])[:120])
    check(f"{tag} · 라벨 SVG 밖 넘침 0", not res["outOfBounds"], ", ".join(res["outOfBounds"])[:120])
    check(f"{tag} · 라벨·노드 원 겹침 0", not res["labelOnCircle"], ", ".join(res["labelOnCircle"])[:120])
    check(f"{tag} · 글씨 크기 {res['minFont']}px ≥ 12px", res["minFont"] >= 12, str(res["minFont"]))
    check(f"{tag} · 터치 영역 최소 {res['minHitW']}×{res['minHitH']}px ≥ 36px", res["minHitW"] >= 36 and res["minHitH"] >= 36, f"{res['minHitW']}×{res['minHitH']}")
    check(f"{tag} · 문서 가로 넘침 0", res["docWidth"][0] <= res["docWidth"][1] + 1, str(res["docWidth"]))
    check(f"{tag} · 차트 카드 넘침 0", res["chartOverflow"][0] <= res["chartOverflow"][1], str(res["chartOverflow"]))
    if mobile:
        check(f"{tag} · 모바일 SVG 폭 {res['svgW']}px ≤ 390px", res["svgW"] <= 390, str(res["svgW"]))
        check(f"{tag} · 모바일 세로형 비율(h > w)", res["svgH"] > res["svgW"], f"{res['svgW']}×{res['svgH']}")
    else:
        check(f"{tag} · 데스크톱 가로형 비율(w > h)", res["svgW"] > res["svgH"], f"{res['svgW']}×{res['svgH']}")


def scroll_network(page) -> None:
    page.evaluate("document.querySelector('#network').scrollIntoView({ block: 'start' })")
    page.evaluate("window.scrollBy(0, -80)")
    page.wait_for_timeout(200)


def main() -> int:
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)

        # ── 데스크톱 1280 ──────────────────────────────────────────────
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        page.on("console", lambda m: errors.append(f"desktop console.{m.type}: {m.text}") if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(f"desktop pageerror: {e}"))
        api_calls: list[str] = []
        page.on("request", lambda r: api_calls.append(r.url) if "/api/" in r.url else None)
        if seed:
            page.route("**/api/**", seed_route)
        page.goto(BASE + "/", wait_until="networkidle")
        page.wait_for_selector("#network .assoc-svg", timeout=40000)
        page.wait_for_timeout(800)

        check("데스크톱 · 연관분석 섹션 표시", page.locator("#network").count() == 1)
        check("데스크톱 · 섹션 제목", "연관분석" in page.inner_text("#network .section-head"), page.inner_text("#network .section-head h2"))
        check("데스크톱 · 모드 탭 2개", page.locator("#network .assoc-tabs button[role=tab]").count() == 2)
        check(
            "데스크톱 · 기본 탭은 AI ↔ 브랜드 추천",
            page.locator('#network .assoc-tabs button[data-mode="brand"]').get_attribute("aria-selected") == "true"
            and page.locator("#network").get_attribute("data-mode") == "brand",
        )
        check("데스크톱 · 인사이트 API 호출 1회(추가 호출 없음)", sum(1 for u in api_calls if "/api/insight/" in u) == 1, str(sum(1 for u in api_calls if "/api/insight/" in u)))
        audit_checks(page, "데스크톱 브랜드", "wide")

        panel_title = page.locator("#network .assoc-panel-title")
        check("데스크톱 · 패널 기본 제목 'AI별 1위 추천'", panel_title.inner_text() == "AI별 1위 추천", panel_title.inner_text())
        check("데스크톱 · 패널 기본 목록 6줄", page.locator("#network .assoc-row").count() == 6, str(page.locator("#network .assoc-row").count()))
        overview_text = page.inner_text("#network .assoc-panel")
        check("데스크톱 · 기본 목록에 1위 표기", "1위" in overview_text and "→" in overview_text)

        # 차트·패널 배치: 데스크톱은 차트 오른쪽에 패널
        chart_box = page.locator("#network .assoc-chart-card").bounding_box()
        panel_box = page.locator("#network .assoc-panel").bounding_box()
        check(
            "데스크톱 · 차트 왼쪽 · 상세 패널 오른쪽",
            panel_box["x"] >= chart_box["x"] + chart_box["width"] - 1 and abs(panel_box["y"] - chart_box["y"]) < 4,
            f"chart=({round(chart_box['x'])},{round(chart_box['y'])},{round(chart_box['width'])}) panel=({round(panel_box['x'])},{round(panel_box['y'])})",
        )

        # 1위 강조선은 앰버(#f2a900)
        top_stroke = page.evaluate("getComputedStyle(document.querySelector('#network .assoc-edge.is-top')).stroke")
        check("데스크톱 · 1위 강조선 앰버색", top_stroke in ("rgb(242, 169, 0)", "#f2a900"), top_stroke)

        # 호버 하이라이트
        model_node = page.locator('#network .assoc-node[data-node-id="anthropic/claude-haiku-5.5"]')
        model_node.hover()
        page.wait_for_timeout(250)
        check("데스크톱 · 호버 시 패널 제목이 AI 이름으로", panel_title.inner_text() == "Claude Haiku 5.5", panel_title.inner_text())
        check("데스크톱 · 호버 시 연결 엣지 하이라이트", page.locator("#network .assoc-edge.is-active").count() >= 1, str(page.locator("#network .assoc-edge.is-active").count()))
        check("데스크톱 · 호버 시 나머지 엣지 흐리게", page.locator("#network .assoc-edge.is-dim").count() >= 1, str(page.locator("#network .assoc-edge.is-dim").count()))
        check("데스크톱 · 호버 시 나머지 노드 흐리게", page.locator("#network .assoc-node.is-dim").count() >= 1, str(page.locator("#network .assoc-node.is-dim").count()))
        hover_rows = page.locator("#network .assoc-row").all_inner_texts()
        check(
            "데스크톱 · 호버 상세 수치('AI → 브랜드 (비율 · 순위)')",
            len(hover_rows) >= 1 and any("Claude Haiku 5.5 →" in t for t in hover_rows) and any("%" in t and "1위" in t for t in hover_rows),
            (hover_rows[0] if hover_rows else "").replace("\n", " ")[:80],
        )
        page.mouse.move(8, 300)
        page.wait_for_timeout(250)
        check("데스크톱 · 호버 해제 시 기본 패널 복귀", panel_title.inner_text() == "AI별 1위 추천", panel_title.inner_text())

        # 클릭 → 고정, 다시 클릭 → 해제
        model_node.click()
        page.wait_for_timeout(250)
        check("데스크톱 · 노드 클릭 시 고정(aria-pressed)", model_node.get_attribute("aria-pressed") == "true")
        check("데스크톱 · 클릭 시 하이라이트 유지", page.locator("#network .assoc-edge.is-dim").count() >= 1 and panel_title.inner_text() == "Claude Haiku 5.5")
        check("데스크톱 · 고정 시 '전체 보기' 버튼", page.locator("#network .assoc-clear").count() == 1)
        check("데스크톱 · 클릭만으로는 노드 위치 변경 없음", page.locator("#network .assoc-reset").count() == 0)
        page.mouse.move(8, 300)
        page.wait_for_timeout(200)
        check("데스크톱 · 마우스를 떼도 클릭 고정 유지", panel_title.inner_text() == "Claude Haiku 5.5" and page.locator("#network .assoc-edge.is-dim").count() >= 1)
        model_node.click()
        page.wait_for_timeout(250)
        check("데스크톱 · 다시 클릭 시 해제", model_node.get_attribute("aria-pressed") == "false" and page.locator("#network .assoc-edge.is-dim").count() == 0 and panel_title.inner_text() == "AI별 1위 추천")

        # 브랜드 노드 클릭 → '전체 보기'로 해제
        target_node = page.locator("#network .assoc-node-target").first
        target_name = "".join(target_node.locator(".assoc-node-label").text_content().split())
        target_node.click()
        page.wait_for_timeout(250)
        check("데스크톱 · 브랜드 노드 클릭 → 패널 제목", "".join(panel_title.inner_text().split()) == target_name, f"{panel_title.inner_text()} / {target_name}")
        target_rows = page.locator("#network .assoc-row").all_inner_texts()
        check(
            "데스크톱 · 브랜드 상세에 AI → 브랜드·비율·답변 수",
            len(target_rows) >= 1 and any("→" in t and "%" in t for t in target_rows),
            (target_rows[0] if target_rows else "").replace("\n", " ")[:90],
        )
        check("데스크톱 · 브랜드 상세 GenRank 링크", page.locator("#network .assoc-panel-foot a").count() == 1)
        page.locator("#network .assoc-clear").click()
        page.wait_for_timeout(200)
        check("데스크톱 · '전체 보기'로 선택 해제", page.locator("#network .assoc-edge.is-dim").count() == 0 and page.locator("#network .assoc-node.is-pinned").count() == 0)

        # 드래그로 노드 옮기기 + 되돌리기
        drag_node = page.locator('#network .assoc-node[data-node-id="openai/gpt-6-luna"]')
        b0 = drag_node.bounding_box()
        t0 = drag_node.get_attribute("transform")
        cx, cy = b0["x"] + b0["width"] / 2, b0["y"] + b0["height"] / 2
        page.mouse.move(cx, cy)
        page.mouse.down()
        page.mouse.move(cx + 44, cy + 26, steps=10)
        page.mouse.up()
        page.wait_for_timeout(250)
        t1 = drag_node.get_attribute("transform")
        check("데스크톱 · 노드 드래그로 위치 이동", t1 != t0, f"{t0} → {t1}")
        check("데스크톱 · 드래그는 선택(고정)으로 바뀌지 않음", page.locator("#network .assoc-node.is-pinned").count() == 0)
        reset_btn = page.locator("#network .assoc-reset")
        check("데스크톱 · 드래그 후 '노드 자리 되돌리기' 노출", reset_btn.count() == 1)
        reset_btn.click()
        page.wait_for_timeout(250)
        check("데스크톱 · 노드 자리 되돌리기", drag_node.get_attribute("transform") == t0, drag_node.get_attribute("transform"))

        # 모드 전환: AI ↔ 인용 출처
        page.locator('#network .assoc-tabs button[data-mode="citation"]').click()
        page.wait_for_timeout(350)
        check(
            "데스크톱 · 인용 출처 탭 전환",
            page.locator("#network").get_attribute("data-mode") == "citation"
            and page.locator('#network .assoc-tabs button[data-mode="citation"]').get_attribute("aria-selected") == "true",
        )
        check("데스크톱 · 인용 모드 패널 제목", panel_title.inner_text() == "AI별 최다 인용 출처", panel_title.inner_text())
        audit_checks(page, "데스크톱 인용", "wide")
        legend = page.inner_text("#network .assoc-legend")
        check("데스크톱 · 인용 모드 범례에 출처 유형", "포털" in legend and "노란 선" in legend, legend.replace("\n", " ")[:100])
        domain_node = page.locator("#network .assoc-node-target").first
        domain_name = "".join(domain_node.locator(".assoc-node-label").text_content().split())
        domain_node.click()
        page.wait_for_timeout(250)
        check("데스크톱 · 도메인 노드 클릭 → 패널 제목", "".join(panel_title.inner_text().split()) == domain_name, f"{panel_title.inner_text()} / {domain_name}")
        domain_rows = page.locator("#network .assoc-row").all_inner_texts()
        check(
            "데스크톱 · 도메인 상세에 AI → 도메인·비율·답변 수",
            len(domain_rows) >= 1 and any("→" in t and "%" in t and "답변" in t for t in domain_rows),
            (domain_rows[0] if domain_rows else "").replace("\n", " ")[:90],
        )
        page.locator('#network .assoc-tabs button[data-mode="brand"]').click()
        page.wait_for_timeout(300)
        check("데스크톱 · 브랜드 탭 복귀 시 선택 초기화", page.locator("#network .assoc-node.is-pinned").count() == 0 and panel_title.inner_text() == "AI별 1위 추천")

        # 긴 브랜드 이름이 있는 신용카드 카테고리에서도 라벨 넘침·겹침 0 (모드·선택 초기화 확인)
        page.locator("#network .assoc-node-model").first.click()
        page.wait_for_timeout(200)
        page.locator(".segments button", has_text="신용카드").click()
        page.wait_for_selector("#network .assoc-svg", timeout=40000)
        page.wait_for_timeout(700)
        check("데스크톱 · 카테고리 전환 시 선택 초기화", page.locator("#network .assoc-node.is-pinned").count() == 0 and page.locator("#network").get_attribute("data-mode") == "brand")
        audit_checks(page, "데스크톱 신용카드(긴 이름)", "wide")
        page.locator('#network .assoc-tabs button[data-mode="citation"]').click()
        page.wait_for_timeout(350)
        audit_checks(page, "데스크톱 신용카드 인용", "wide")

        # 스크린샷: 은행·뱅킹 브랜드 모드, Claude 노드 선택 상태
        page.locator(".segments button", has_text="은행·뱅킹").click()
        page.wait_for_selector("#network .assoc-svg", timeout=40000)
        page.wait_for_timeout(700)
        page.locator('#network .assoc-node[data-node-id="anthropic/claude-haiku-5.5"]').click()
        page.wait_for_timeout(300)
        scroll_network(page)
        shot = OUT_DIR / "genrank_network_chart.png"
        page.locator("#network").screenshot(path=str(shot))
        check("데스크톱 · 스크린샷 저장", shot.exists() and shot.stat().st_size > 20000, str(shot))

        # ── 모바일 390 ────────────────────────────────────────────────
        mobile = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
        mpage = mobile.new_page()
        mpage.on("console", lambda m: errors.append(f"mobile console.{m.type}: {m.text}") if m.type == "error" else None)
        mpage.on("pageerror", lambda e: errors.append(f"mobile pageerror: {e}"))
        if seed:
            mpage.route("**/api/**", seed_route)
        mpage.goto(BASE + "/", wait_until="networkidle")
        mpage.wait_for_selector("#network .assoc-svg", timeout=40000)
        mpage.wait_for_timeout(800)

        audit_checks(mpage, "모바일 브랜드", "compact", mobile=True)
        m_title = mpage.locator("#network .assoc-panel-title")
        m_chart = mpage.locator("#network .assoc-chart-card").bounding_box()
        m_panel = mpage.locator("#network .assoc-panel").bounding_box()
        check(
            "모바일 · 차트 위 · 상세 패널 아래(상하 배치)",
            m_panel["y"] >= m_chart["y"] + m_chart["height"] - 1 and m_panel["width"] <= 390,
            f"chart_bottom={round(m_chart['y'] + m_chart['height'])} panel_top={round(m_panel['y'])}",
        )
        check("모바일 · 탭 버튼 터치 높이 ≥ 40px", mpage.locator("#network .assoc-tabs button").first.bounding_box()["height"] >= 40, str(round(mpage.locator("#network .assoc-tabs button").first.bounding_box()["height"])))

        m_claude = mpage.locator('#network .assoc-node[data-node-id="anthropic/claude-haiku-5.5"]')
        m_claude.tap()
        mpage.wait_for_timeout(300)
        check("모바일 · 노드 탭 → 고정·하이라이트", m_claude.get_attribute("aria-pressed") == "true" and mpage.locator("#network .assoc-edge.is-dim").count() >= 1)
        check("모바일 · 탭 시 패널 제목 갱신", m_title.inner_text() == "Claude Haiku 5.5", m_title.inner_text())
        m_rows = mpage.locator("#network .assoc-row").all_inner_texts()
        check("모바일 · 탭 상세 수치", len(m_rows) >= 1 and any("Claude Haiku 5.5 →" in t and "%" in t for t in m_rows), (m_rows[0] if m_rows else "").replace("\n", " ")[:80])
        m_claude.tap()
        mpage.wait_for_timeout(300)
        check("모바일 · 다시 탭 → 고정 해제", m_claude.get_attribute("aria-pressed") == "false" and mpage.locator("#network .assoc-edge.is-dim").count() == 0 and m_title.inner_text() == "AI별 1위 추천")

        m_up = mpage.locator('#network .assoc-node[data-node-id="openai/gpt-6-luna"]')
        m_b0 = m_up.bounding_box()
        t0_m = m_up.get_attribute("transform")
        mpage.mouse.move(m_b0["x"] + m_b0["width"] / 2, m_b0["y"] + m_b0["height"] / 2)
        mpage.mouse.down()
        mpage.mouse.move(m_b0["x"] + m_b0["width"] / 2 + 30, m_b0["y"] + m_b0["height"] / 2 - 18, steps=8)
        mpage.mouse.up()
        mpage.wait_for_timeout(250)
        check("모바일 · 노드 드래그 이동", m_up.get_attribute("transform") != t0_m, m_up.get_attribute("transform"))
        mpage.locator("#network .assoc-reset").click()
        mpage.wait_for_timeout(200)
        check("모바일 · 노드 자리 되돌리기", m_up.get_attribute("transform") == t0_m)

        m_target = mpage.locator("#network .assoc-node-target").first
        m_target.tap()
        mpage.wait_for_timeout(300)
        check("모바일 · 상대 노드 탭 → 패널 갱신·전체 보기 노출", mpage.locator("#network .assoc-clear").count() == 1 and m_title.inner_text() != "AI별 1위 추천", m_title.inner_text())
        mpage.locator("#network .assoc-clear").tap()
        mpage.wait_for_timeout(250)
        check("모바일 · '전체 보기' 탭으로 해제", mpage.locator("#network .assoc-edge.is-dim").count() == 0)

        mpage.locator('#network .assoc-tabs button[data-mode="citation"]').tap()
        mpage.wait_for_timeout(400)
        check("모바일 · 인용 출처 탭 전환", mpage.locator("#network").get_attribute("data-mode") == "citation")
        audit_checks(mpage, "모바일 인용", "compact", mobile=True)
        m_domain = mpage.locator("#network .assoc-node-target").first
        m_domain_name = "".join(m_domain.locator(".assoc-node-label").text_content().split())
        m_domain.tap()
        mpage.wait_for_timeout(300)
        check("모바일 · 도메인 노드 탭 → 패널 제목", "".join(m_title.inner_text().split()) == m_domain_name, f"{m_title.inner_text()} / {m_domain_name}")
        mpage.locator('#network .assoc-tabs button[data-mode="brand"]').tap()
        mpage.wait_for_timeout(400)
        mpage.locator("#network .assoc-node-target").first.tap()
        mpage.wait_for_timeout(300)
        scroll_network(mpage)
        mshot = OUT_DIR / "genrank_network_chart_mobile.png"
        mpage.locator("#network").screenshot(path=str(mshot))
        check("모바일 · 스크린샷 저장", mshot.exists() and mshot.stat().st_size > 20000, str(mshot))
        mobile.close()
        browser.close()

    check("콘솔 오류 0", len(errors) == 0, "; ".join(errors)[:240])
    failed = [name for name, ok, _ in checks if not ok]
    print(f"\n{len(checks) - len(failed)}/{len(checks)} 통과")
    if failed:
        print("실패:", ", ".join(failed))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
