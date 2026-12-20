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

        # 카테고리 전환: 카페·베이커리 (지역 질문)
        page.locator(".segments button", has_text="카페·베이커리").click()
        page.wait_for_selector(".stat-grid", timeout=30000)
        page.wait_for_selector("#regional .region-card", timeout=30000)
        page.wait_for_timeout(800)
        check("지역 카드 6개", page.locator("#regional .region-card").count() == 6)
        busan_q = page.locator("#regional .region-detail h3").inner_text()
        page.locator("#regional .region-chips button", has_text="제주").click()
        page.wait_for_timeout(400)
        jeju_q = page.locator("#regional .region-detail h3").inner_text()
        check("지역 선택 전환", "부산" in busan_q and "제주" in jeju_q, f"{busan_q} → {jeju_q}")
        check("지역별 답변 카드 6장", page.locator("#regional .answer-card").count() == 6)

        # 카테고리 전환: 치과
        page.locator(".segments button", has_text="치과").click()
        page.wait_for_selector(".stat-grid", timeout=30000)
        page.wait_for_selector("#regional .region-card", timeout=30000)
        page.wait_for_timeout(600)
        check("치과 지역 카드", page.locator("#regional .region-card").count() == 6)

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
