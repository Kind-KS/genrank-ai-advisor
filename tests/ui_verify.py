#!/usr/bin/env python3
"""AI 추천 판독기 — 로컬 브라우저 동작 검증 (Playwright).

사용법:
  1) API 키를 .env.local에 둔 뒤 서버 실행: npm run build && npm start
  2) python3 tests/ui_verify.py http://127.0.0.1:3000

환경변수 PLAYWRIGHT_CHROMIUM_EXECUTABLE을 주면 그 실행 파일로 Chromium을 엽니다.
"""
from __future__ import annotations

import os
import sys
import urllib.error
import urllib.request

from playwright.sync_api import sync_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:3000").rstrip("/")
checks: list[tuple[str, bool, str]] = []
errors: list[str] = []


def check(name: str, ok: bool, detail: str = "") -> None:
    checks.append((name, ok, detail))
    print(("PASS " if ok else "FAIL ") + name + (f"  — {detail}" if detail else ""))


def main() -> int:
    os.makedirs(os.path.join(os.path.dirname(os.path.abspath(__file__)), "shots"), exist_ok=True)
    with sync_playwright() as p:
        launch_kw: dict = {"headless": True}
        exe = os.environ.get("PLAYWRIGHT_CHROMIUM_EXECUTABLE")
        if exe and os.path.exists(exe):
            launch_kw["executable_path"] = exe
        browser = p.chromium.launch(**launch_kw)

        page = browser.new_page(viewport={"width": 1280, "height": 900})
        page.on(
            "console",
            lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None,
        )
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.goto(BASE + "/", wait_until="networkidle")
        page.wait_for_selector(".stat-grid", timeout=30000)
        page.wait_for_timeout(1500)

        check("문서 제목", "AI 추천 판독기" in page.title(), page.title())
        check("첫 화면 제목", "AI 6곳" in page.inner_text("h1"), page.inner_text("h1"))
        check("카테고리 탭 6개", page.locator(".segments button").count() == 6)
        check("판독 요약 카드 4장", page.locator(".stat-card").count() == 4)
        check("AI 6곳 추천 카드", page.locator(".model-pick-card").count() == 6)
        check("AI 언급 히트맵 상위 10", page.locator(".heatmap tbody tr").count() == 10)
        check("인용 출처 카드 6장", page.locator(".cite-card").count() == 6)
        check(
            "연관분석 네트워크 렌더링(노드 14·엣지)",
            page.locator("#network .assoc-svg .assoc-node").count() == 14
            and page.locator("#network .assoc-edge").count() > 0,
            f"nodes={page.locator('#network .assoc-node').count()} edges={page.locator('#network .assoc-edge').count()}",
        )
        check("주간 순위 10행", page.locator(".rank-table tbody tr").count() == 10)
        check("질문 탭", page.locator(".q-tab").count() >= 3, str(page.locator(".q-tab").count()))
        check("질문별 AI 답변 카드 6장", page.locator("#questions .answer-card").count() == 6)
        check("측정 주 표기", "측정 주" in page.inner_text("#verdict"), page.inner_text("#verdict .section-sub")[:80])

        footer = page.inner_text("footer")
        for required in [
            "출처: GenRank.com",
            "Powered by GenRank",
            "GenRank API v2",
            "MIT License",
            "Copyright (c) 2026 Kind-KS",
            "Toss Design System",
            "단국대학교",
            "Basic System 103",
            "Natural Earth",
            "퍼블릭 도메인",
            "Next.js",
            "Pretendard",
        ]:
            check(f"푸터 표기 · {required}", required in footer)

        # AI 추천 차이: 카테고리 1위와 다른 곳을 가장 자주 부른 AI에 '다른 선택' 배지
        check(
            "다른 선택 배지 또는 일치 배지",
            page.locator(".model-pick-card .badge").count() == 6,
            str(page.locator(".model-pick-card .badge").count()),
        )

        # 질문 탭 전환
        first_q = page.locator("#questions .q-head h3").inner_text()
        page.locator(".q-tab").nth(1).click()
        page.wait_for_timeout(1500)
        second_q = page.locator("#questions .q-head h3").inner_text()
        check("질문 탭 전환", first_q != second_q and len(second_q) > 2, second_q[:40])

        # 카테고리 전환: 신용카드
        page.locator(".segments button", has_text="신용카드").click()
        page.wait_for_selector(".stat-grid", timeout=30000)
        page.wait_for_timeout(1200)
        check("카테고리 전환 · 신용카드", "신용카드" in page.inner_text(".category-head h2"), page.inner_text(".category-head h2"))
        check("전국 카테고리 지역 안내", "전국 단위로 측정" in page.inner_text("#regional"))

        # 카테고리 전환: 카페·베이커리 (지역 질문 → 지도 히트맵)
        page.locator(".segments button", has_text="카페·베이커리").click()
        page.wait_for_selector(".stat-grid", timeout=30000)
        page.wait_for_selector("#regional .kr-map", timeout=40000)
        page.wait_for_timeout(800)
        check("지역 선택 버튼 6개", page.locator("#regional .region-chips button").count() == 6)
        check("지도 활성 지역 6곳", page.locator("#regional .region-hit").count() == 6)
        check(
            "지도 시도 경계 17개(비활성 12포함)",
            page.locator("#regional .province-shape").count() == 12
            and page.locator("#regional .region-shape").count() == 6,
            f"inactive={page.locator('#regional .province-shape').count()} active={page.locator('#regional .region-shape').count()}",
        )
        check("히트맵 범례 4단계+미수집", page.locator("#regional .legend-step").count() == 5)
        check("히트맵 지표 토글 3개", page.locator("#regional .metric-toggle button").count() == 3)
        default_values = [t.strip() for t in page.locator("#regional .region-label-value").all_text_contents()]
        check("지역별 수치 라벨(기본 지표)", len(default_values) == 6 and all(v.endswith("회") for v in default_values), str(default_values))
        map_note = page.inner_text("#regional .region-map-card")
        for label in ["Natural Earth", "1위 브랜드 언급 횟수", "AI 첫 추천 일치도", "4주 언급 총횟수"]:
            check(f"지도 카드 문구 · {label}", label in map_note)

        busan_q = page.locator("#regional .region-question").inner_text()
        busan_name = page.locator("#regional .region-detail-name").inner_text()
        check("기본 선택 지역 · 부산광역시", "부산광역시" in busan_name and "부산" in busan_q, f"{busan_name} / {busan_q}")

        # 지도에서 지역 클릭 → 상세 패널 전환
        page.locator('#regional .region-hit[data-region="jeju"] .region-shape').click()
        page.wait_for_timeout(400)
        jeju_name = page.locator("#regional .region-detail-name").inner_text()
        jeju_q = page.locator("#regional .region-question").inner_text()
        check("지도 클릭 전환 · 제주", "제주" in jeju_name and "제주" in jeju_q, f"{jeju_name} / {jeju_q}")
        check(
            "지도 선택 상태 반영",
            page.locator('#regional .region-hit[data-region="jeju"]').get_attribute("aria-pressed") == "true"
            and page.locator('#regional .region-hit[data-region="busan"]').get_attribute("aria-pressed") == "false",
        )
        check("지역별 답변 카드 6장", page.locator("#regional .answer-card").count() == 6)
        check("선택 지역 지표 카드 3장", page.locator("#regional .region-stat").count() == 3)

        # 수원시(점 마커)도 클릭으로 전환된다
        page.locator('#regional .region-hit[data-region="gg-suwon"] .region-dot').click()
        page.wait_for_timeout(400)
        suwon_name = page.locator("#regional .region-detail-name").inner_text()
        check("지도 클릭 전환 · 수원시", "수원시" in suwon_name, suwon_name)

        # 지역 칩 전환
        page.locator("#regional .region-chips button", has_text="대구").click()
        page.wait_for_timeout(400)
        daegu_name = page.locator("#regional .region-detail-name").inner_text()
        check("지역 칩 전환 · 대구", "대구" in daegu_name, daegu_name)

        # 히트맵 지표 전환: AI 첫 추천 일치도
        page.locator("#regional .metric-toggle button", has_text="AI 첫 추천 일치도").click()
        page.wait_for_timeout(400)
        agree_values = [t.strip() for t in page.locator("#regional .region-label-value").all_text_contents()]
        agree_legend = [t.strip() for t in page.locator("#regional .legend-step").all_text_contents()]
        check("지표 전환 · 일치도 라벨 %", len(agree_values) == 6 and all(v.endswith("%") for v in agree_values), str(agree_values))
        check("지표 전환 · 범례 %", sum(1 for t in agree_legend if t.endswith("%")) == 4, str(agree_legend))
        page.locator("#regional .metric-toggle button", has_text="4주 언급 총횟수").click()
        page.wait_for_timeout(300)
        total_legend = [t.strip() for t in page.locator("#regional .legend-step").all_text_contents()]
        check("지표 전환 · 총횟수 범례", sum(1 for t in total_legend if t.endswith("회")) == 4, str(total_legend))
        page.locator("#regional .metric-toggle button", has_text="1위 브랜드 언급 횟수").click()
        page.wait_for_timeout(300)

        # 호버 툴팁
        page.locator('#regional .region-hit[data-region="busan"]').hover()
        page.wait_for_timeout(400)
        tooltip = page.locator("#regional .map-tooltip")
        check("호버 툴팁 표시", tooltip.count() == 1 and tooltip.is_visible())
        if tooltip.count():
            tt = tooltip.inner_text()
            check("툴팁 · 1위 브랜드와 수치", "부산광역시" in tt and "4주 최다 언급" in tt and "회" in tt, tt.replace("\n", " ")[:120])
        page.mouse.move(5, 5)
        page.wait_for_timeout(200)
        check("툴팁 숨김", page.locator("#regional .map-tooltip").count() == 0)

        # 카테고리 전환: 치과
        page.locator(".segments button", has_text="치과").click()
        page.wait_for_selector(".stat-grid", timeout=30000)
        page.wait_for_selector("#regional .kr-map", timeout=40000)
        page.wait_for_timeout(600)
        check("치과 지도 활성 지역", page.locator("#regional .region-hit").count() == 6)
        dental_values = [t.strip() for t in page.locator("#regional .region-label-value").all_text_contents()]
        check("치과 지역별 수치 라벨", len(dental_values) == 6 and all(v.endswith("회") for v in dental_values), str(dental_values))

        page.screenshot(path=os.path.join(os.path.dirname(os.path.abspath(__file__)), "shots", "desktop.png"), full_page=True)

        # 모바일
        mobile = browser.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2)
        mobile.on(
            "console",
            lambda m: errors.append(f"mobile console.{m.type}: {m.text}") if m.type == "error" else None,
        )
        mobile.on("pageerror", lambda e: errors.append(f"mobile pageerror: {e}"))
        mobile.goto(BASE + "/", wait_until="networkidle")
        mobile.wait_for_selector(".stat-grid", timeout=30000)
        mobile.wait_for_timeout(1200)
        widths = mobile.evaluate("[document.documentElement.scrollWidth, window.innerWidth]")
        check("모바일 가로 넘침 없음", widths[0] <= widths[1] + 1, str(widths))
        check("모바일 탭 6개", mobile.locator(".segments button").count() == 6)
        check(
            "모바일 연관분석 네트워크 세로형",
            mobile.locator("#network .assoc-svg").get_attribute("data-layout") == "compact"
            and mobile.locator("#network .assoc-node").count() == 14,
        )

        # 모바일 지역 히트맵: 지도 상단 · 상세 하단 · 가로 넘침 0
        mobile.locator(".segments button", has_text="카페·베이커리").click()
        mobile.wait_for_selector("#regional .kr-map", timeout=40000)
        mobile.wait_for_timeout(900)
        m_widths = mobile.evaluate("[document.documentElement.scrollWidth, window.innerWidth]")
        check("모바일 지도 히트맵 가로 넘침 없음", m_widths[0] <= m_widths[1] + 1, str(m_widths))
        map_box = mobile.locator("#regional .kr-map").bounding_box()
        detail_box = mobile.locator("#regional .region-detail").bounding_box()
        check(
            "모바일 지도 상단 · 상세 하단",
            bool(map_box and detail_box and map_box["y"] < detail_box["y"] and map_box["width"] <= 390),
            f"map={map_box and (round(map_box['x']), round(map_box['y']), round(map_box['width']))} detail_y={detail_box and round(detail_box['y'])}",
        )
        check("모바일 지도 활성 지역 6곳", mobile.locator("#regional .region-hit").count() == 6)
        mobile.locator('#regional .region-hit[data-region="daegu"] .region-shape').click()
        mobile.wait_for_timeout(400)
        check("모바일 지도 탭 전환", "대구" in mobile.locator("#regional .region-detail-name").inner_text())
        mobile.screenshot(path=os.path.join(os.path.dirname(os.path.abspath(__file__)), "shots", "mobile.png"), full_page=True)

        browser.close()

    # API 오류/헬스 응답
    try:
        urllib.request.urlopen(BASE + "/api/health", timeout=10).read()
        health_ok = True
    except urllib.error.URLError:
        health_ok = False
    check("GET /api/health", health_ok)

    req = urllib.request.Request(BASE + "/api/insight/unknown-category")
    try:
        urllib.request.urlopen(req, timeout=10)
        unknown_status = 200
    except urllib.error.HTTPError as exc:
        unknown_status = exc.code
    check("알 수 없는 카테고리 404", unknown_status == 404, str(unknown_status))

    check("콘솔 오류 없음", len(errors) == 0, "; ".join(errors)[:200])

    failed = [name for name, ok, _ in checks if not ok]
    print(f"\n{len(checks) - len(failed)}/{len(checks)} 통과")
    if failed:
        print("실패:", ", ".join(failed))
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
