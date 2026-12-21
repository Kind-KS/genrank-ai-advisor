# AI 추천 판독기 — 소비자용 AI 6곳 추천 판독기

**GenRank.com 공모전 개발 트랙 · 참가번호 0039**

은행·신용카드·보험·외식 프랜차이즈·카페·치과를 고를 때 ChatGPT·네이버 AI·Claude·Gemini·구글 AI 개요가 서로 다른 곳을 추천해 무엇을 믿어야 할지 헷갈리는 소비자가, AI 6곳의 추천 차이와 그 근거(인용 출처), 최근 4주 순위 변동, 지역별 차이를 한 화면에서 비교하려고 여는 서비스입니다.

지금은 같은 질문을 AI마다 따로 물어 답을 대조하거나, 블로그·커뮤니티 후기만 보고 고릅니다. AI 추천 판독기는 GenRank.com이 매주 AI 6곳에 같은 질문을 해 모은 순위·언급·인용·지역 자료를 엮어, 어느 AI가 같은 곳을 꼽았는지, 어느 AI가 어떤 출처에 기대는지, 최근 4주에 순위가 어떻게 움직였는지, 내 지역에서 꼽은 곳이 다른지를 30초 안에 보여 줍니다. 측정 주(한국 시간 일요일 시작)가 바뀌면 순위와 4주 흐름이 갱신되므로 다시 열어 볼 이유가 생깁니다.

- 서비스 이름: **AI 추천 판독기**
- 참가 번호: **0039**
- 공개 저장소: <https://github.com/Kind-KS/genrank-ai-advisor>
- 배포 주소: <https://genrank-ai-advisor.vercel.app> (Vercel Hobby)
- 데이터 출처: **GenRank API v2** · 화면·문서 표기 `출처: GenRank.com`

---

## 1. 무엇을 판독하나 (심사 기준 2축 이상 결합)

GenRank.com은 AI 6곳(GPT-6 Luna, Naver AI Briefing, Claude Haiku 5.5, Gemini 3.5 Flash-Lite, Google AI Overviews, Naver AI Tab)에 매주 같은 질문을 하고, 답변에 나온 브랜드를 세어 카테고리 순위를 냅니다. 이 서비스는 순위표를 다시 그리는 데서 멈추지 않고 네 가지 갈래의 데이터를 한 판독문으로 엮습니다.

| 축 | GenRank API v2 원천 | 화면에서 하는 일 |
| --- | --- | --- |
| **AI 6곳별 추천 차이** | `GET /categories/{key}/matrix`, `GET /questions/{slug}/results` | AI마다 최다 언급 브랜드와 언급 비율(언급/답변)을 비교합니다. 카테고리 1위와 다른 곳을 가장 자주 부른 AI에는 `다른 선택` 배지를 달고, 히트맵에서 브랜드 × AI 언급 비율을 보여 줍니다. 질문을 고르면 AI 6곳이 그 질문에서 첫 번째로 꼽은 브랜드와 인용 도메인, 4주 중 언급 횟수를 따로 봅니다. |
| **인용 출처 성향** | `GET /categories/{key}/citations` | AI별 답변 인용률(`cited_answers/answers`), 출처 유형 구성(포털·소셜·커뮤니티·디렉터리·쇼핑·언론·참고자료·공공·기타), AI별 상위 인용 도메인, 카테고리 상위 인용 도메인을 보여 줍니다. 같은 질문에서 AI 답이 갈리는 이유가 어떤 출처에 기댔는지로 드러납니다. |
| **연관분석 네트워크 차트** | `GET /categories/{key}/matrix`, `GET /categories/{key}/citations` (추가 호출 없음) | `/api/insight`가 이미 돌려주는 언급 비율과 인용 도메인을 그래프로 다시 그립니다. `AI ↔ 브랜드 추천` 탭에서는 AI 6곳과 상위 8개 브랜드를, `AI ↔ 인용 출처` 탭에서는 AI 6곳과 상위 인용 도메인 8곳을 선으로 잇습니다. 선의 굵기·진하기는 그 AI가 그 브랜드를 언급한 비율(또는 그 도메인을 인용한 비율)이고, 노란 선은 AI마다 1번으로 꼽은 상대입니다. 노드를 누르거나 마우스를 올리면 이어진 곳만 남기고 「AI → 브랜드 (비율 · 순위)」 수치를 옆 패널에 보여 줍니다. 노드를 끌어 옮길 수 있고 「전체 보기」로 선택을 풉니다. |
| **4주 순위 변동** | `GET /categories/{key}/rankings`, `GET /categories/{key}/history` | 주간 1위와 전주 순위 변화, 4주(2026-11-29~2026-12-20) 사이 가장 많이 오른·내린 브랜드, 상위 10개 브랜드의 4주 순위 추이(스파크라인)와 4주 변화 계단을 보여 줍니다. |
| **한국 지역별 차이 — 지도 히트맵** | `GET /regions`, `GET /questions/{leaf}--{region}/results` | 카페·베이커리와 치과는 GenRank.com이 전국 질문과 별도로 지역 질문을 측정합니다. 대한민국 시도 지도 위에 부산·대구·대전·인천·제주·수원 6개 지역을 히트맵으로 칠하고, 지표를 `1위 브랜드 언급 횟수`(4주 최다 언급 브랜드의 총 언급 횟수) · `AI 첫 추천 일치도`(%) · `4주 언급 총횟수`로 바꿔 봅니다. 지도에서 지역을 클릭하면 그 지역의 AI 6곳별 첫 추천과 인용 도메인으로 상세 패널이 바로 바뀝니다. |

측정 주, 방법론 버전(`methodology_version`), `출처: GenRank.com`을 화면 곳곳에 적습니다. 화면의 숫자와 순위는 GenRank API 응답 값을 그대로 쓰며, 점수를 다시 매기거나 가공한 순위를 GenRank.com의 결과인 것처럼 보여 주지 않습니다.

### 누가, 언제, 왜 여나

- **대상**: 은행·카드·보험·외식·카페·치과처럼 돈이 걸린 소비 선택을 앞두고 AI에게 추천을 받아 본 사람.
- **쓰는 상황**: 예를 들어 "예적금 금리 높은 은행 추천해 줘"를 ChatGPT에도, 네이버 AI 브리핑에도 물어 본 뒤 답이 달라 어디를 믿어야 할지 모를 때 이 화면을 엽니다.
- **얻는 것**: ① AI 6곳이 같은 곳을 꼽았는지 다른 곳을 꼽았는지, ② 차이가 나면 어떤 출처에 기댄 답인지(예: 네이버 AI는 `blog.naver.com`, GPT-6 Luna는 카카오뱅크·토스뱅크 공식 사이트), ③ 최근 4주에 갑자기 오른 브랜드는 무엇인지, ④ 부산·제주에서는 전국 순위와 다른 곳이 추천되는지를 한 번에 판단합니다.
- **다시 여는 이유**: 측정 주가 일요일에 바뀌면 주간 1위·4주 흐름·질문별 답변이 새 값으로 갱신됩니다.

### GenRank.com 데이터가 없으면 성립하지 않는가

이 서비스의 화면에 나오는 순위, AI별 언급 횟수·비율, 인용 출처 유형·도메인, 4주 순위 기록, 지역별 AI 추천은 모두 GenRank API v2 응답에서 나옵니다. 서버 코드(`app/api/insight/[category]/route.js`, `app/api/question/[slug]/route.js`, `app/api/regional/[category]/route.js`)가 카테고리·질문·지역별로 GenRank API를 직접 호출하며, 데이터가 없으면 판독문과 차트를 만들 수 없습니다. `data/seed.json`은 API가 재시도 가능한 오류(분당 한도 429, 5xx, 시간 초과)를 돌려줄 때만 쓰는 파생 캐시입니다.

---

## 2. 아키텍처

```
브라우저 (React 19 클라이언트 컴포넌트)
   ├─ GET /api/insight/[category]   → 판독 요약·AI 6곳 차이·인용 출처·4주 흐름
   ├─ GET /api/question/[slug]      → 질문 하나의 AI 6곳 답변 비교
   ├─ GET /api/regional/[category]  → 지역 6곳 × AI 6곳 추천 비교 + 지도 히트맵 수치 (카페·치과)
   └─ GET /api/health               → 배포·환경변수 확인
                    │  (서버 사이드에서만 호출 · API 키는 브라우저에 내려가지 않음)
                    ▼
        Next.js Route Handlers (Vercel Serverless Functions)
                    │  Authorization: Bearer $GENRANK_API_KEY
                    ▼
        GenRank API v2  (https://www.genrank.com/api/v2)
```

### 왜 서버 사이드 프록시인가

GenRank API v2는 CORS 헤더를 보내지 않으므로 브라우저에서 직접 부를 수 없고, 키를 페이지에 넣으면 공개됩니다. 이 서비스는 키를 서버 환경변수 `GENRANK_API_KEY`로만 읽고, 브라우저는 자사 `/api/...` 라우트만 부릅니다. 응답 JSON에도 키가 들어가지 않습니다.

### 라우트별 GenRank 호출

| 자사 라우트 | 부르는 GenRank API v2 | 비고 |
| --- | --- | --- |
| `GET /api/insight/[category]` | `/categories/{key}/rankings?limit=50`<br>`/categories/{key}/matrix?limit=15`<br>`/categories/{key}/history?weeks=8&top=15`<br>`/categories/{key}/citations?limit=20&urls=3`<br>`/categories/{key}/questions?limit=100`<br>지역 카테고리는 `/regions` 추가 | 병렬 호출. `rankings`와 `matrix`만 필수로 두고 나머지는 실패 시 `partial`에 이름을 남긴 채 나머지로 판독을 이어 갑니다. `partial`이 비어 있지 않으면 `Cache-Control: no-store`로 내려 엣지에 캐시하지 않습니다. |
| `GET /api/question/[slug]` | `/questions/{slug}/results` | 상위 5개 브랜드, 인용 도메인, 4주 언급 셀, 답변 일부(240자)만 추려 반환합니다. |
| `GET /api/regional/[category]` | `/regions`<br>`/questions/{key}--{region}/results?region_id=...` (6개 지역) | `/regions`에서 `leaves.published=true`인 지역만 부르고, 같은 응답으로 지역 커버리지(`catalog`: 전체 84곳 = 광역 17·시군구 67, 카테고리 공개 75곳·치과 73곳)를 함께 계산합니다. 각 지역 응답의 `cells_4w`(4주 언급 셀)에서 AI 6곳 패널의 언급 횟수를 뽑아 히트맵 수치(`heat`: `agreement`·`topBrand`·`totalMentions`)를 만듭니다. 일부 지역만 성공하면 `partial`과 함께 `Cache-Control: no-store`를 보냅니다. |
| `GET /api/health` | 없음 | `apiKeyConfigured`만 불리언으로 알려 줍니다. |

### 캐싱과 호출 한도 관리

- **서버 메모리 캐시**: 같은 인스턴스에서 같은 GenRank 경로·파라미터를 10분 동안 재사용합니다(`lib/genrank.js`).
- **엣지 캐시**: `/api/insight`, `/api/question`, `/api/regional` 응답에
  `Cache-Control: public, s-maxage=21600, stale-while-revalidate=86400`(6시간)을 붙여 Vercel Edge가 카테고리·질문·지역별 응답을 재사용합니다. GenRank 한국어 인덱스는 일요일에 한 번 바뀌므로 6시간 캐시는 최신성을 해치지 않습니다.
- **부분 실패 응답은 캐시하지 않음**: `partial`이 있는 응답(insight·regional 모두)은 `Cache-Control: no-store`로 내려 다음 요청이 빠진 부분을 바로 다시 시도합니다. 완전한 응답만 6시간 엣지 캐시를 탑니다.
- **한도**: 대회 참가 키 한도는 분당 30건·하루 1,000건·한 달 10,000건입니다(2026-12-21 확인, 2027-01-19까지). 화면 한 번(은행·뱅킹 기준)은 GenRank 호출 6건(판독 5 + 첫 질문 1)입니다. 지역 카테고리는 지역 요약까지 최대 13건입니다. 엣지 캐시가 켜진 뒤에는 같은 카테고리를 다시 열어도 GenRank 호출이 늘지 않습니다.
- **오류 처리**: 429·5xx·시간 초과가 나면 `npm run build:seed`로 만들어 둔 2026-12-21 파생 스냅샷(`data/seed.json`, 6개 카테고리만)을 `저장 스냅샷을 보여 주고 있습니다` 배너와 `다시 시도` 버튼과 함께 보여 줍니다. 키가 없거나 인증에 실패하면 스냅샷으로 숨기지 않고 오류 화면과 오류 코드를 보여 줍니다.
- **빈 결과·느린 응답**: 로딩 스켈레톤, 질문·지역별 오류 카드, 상류 응답 9초 제한(`AbortSignal.timeout`), AI 답변이 비었거나 브랜드를 꼽지 못한 경우의 안내 문구를 넣었습니다.

### 큐레이션 범위

- **카테고리 6개**: 은행 및 뱅킹(`services-financial-banks`), 신용카드(`services-financial-creditcards`), 보험(`services-financial-insurance`), 외식 프랜차이즈(`services-restaurant-brands`), 카페 및 베이커리(`places-cafes`), 치과(`services-health-dental`).
- **지역 6개**(카페·치과): 부산광역시, 대구광역시, 대전광역시, 인천광역시, 제주특별자치도, 수원시.
- **지도**: `lib/korea-map.js`의 대한민국 17개 시도 경계 SVG(Natural Earth 1:10m Admin 1 – States, Provinces 퍼블릭 도메인을 단순화, 울릉도·독도·백령도 등 먼 섬 생략). 불러온 5개 광역시·도는 시도 경계를, 수원시는 경기도 안의 점으로 표시합니다. 색이 칠해지지 않은 회색 시도는 이 화면에서 불러오지 않은 지역입니다.
- **지역 커버리지**: GenRank API v2 `/regions`는 2026-12-21 기준 광역 17곳·시군구 67곳(총 84곳)을 제공하고, 그중 카페·베이커리는 75곳, 치과는 73곳에서 지역 질문이 공개되어 있습니다. 분당 30건·하루 1,000건 호출 한도를 지키려고 이 서비스는 6곳만 6시간 캐시로 불러오고, 나머지는 지도에서 회색으로 둡니다.
- 은행·신용카드·보험·외식 프랜차이즈는 GenRank.com에 지역 질문이 없어 지역 구간에서 그 사실을 안내합니다.

### 저장소에 무엇을 두나

- 공개 저장소에는 서비스 동작에 필요한 코드와 **6개 카테고리의 파생 캐시**(`data/seed.json`, 약 600KB)만 둡니다. 622개 카테고리 전체나 지수 전체 원본은 두지 않습니다.
- 원본 API 응답 스냅샷(2026-12-21, 110개 JSON, 약 7MB)은 비공개 저장소 `Kind-KS/genrank-raw-backup`에 날짜별로 보관합니다. 수집 스크립트(`scripts/fetch_snapshot.py`, `fetch_categories.py`, `fetch_details.py`)는 API 키를 환경변수에서만 읽습니다.
- API 키는 어느 저장소에도 커밋하지 않습니다. `.env.local`은 `.gitignore`에 들어 있습니다.

---

## 3. 화면 구성

1. **이번 주 판독 요약** — 주간 1위, AI 최다 언급 일치(6곳 중 몇 곳), 최다 언급 갈래, 4주 급상승 브랜드, 사람이 읽는 판독 리포트 4~5줄.
2. **AI 6곳 추천 차이** — AI별 최다 언급 카드 6장 + 브랜드 × AI 언급 비율 히트맵(상위 10개 브랜드, 15개까지 데이터 보유).
3. **연관분석 네트워크** — AI 6곳과 브랜드·인용 도메인을 잇는 인터랙티브 SVG 네트워크 그래프입니다. `AI ↔ 브랜드 추천`(기본)과 `AI ↔ 인용 출처` 두 탭을 오가며 보고, 노드를 호버·클릭(탭)하면 이어진 노드·엣지만 하이라이트되면서 오른쪽(모바일은 아래) 패널에 연결 수치가 뜹니다. 노드는 끌어서 옮길 수 있고 「노드 자리 되돌리기」로 제자리로 돌립니다. 데스크톱은 좌우 2열 가로형(900×560 viewBox), 모바일 390px은 위아래 2열 세로형(360×590 viewBox)으로 viewBox 비율 자체를 바꾸고 라벨을 두 줄까지 접어 글씨가 작아지지 않게 했습니다. 외부 차트 라이브러리 없이 순수 React + SVG로 그립니다.
4. **인용 출처** — AI별 출처 유형 구성 막대와 상위 인용 도메인 카드 6장, 출처 유형 안내, 카테고리 상위 인용 도메인 표.
5. **4주 흐름** — 4주 상승·하락 스포트라이트, 주간 순위 상위 10 표(점수, 전주 대비, 4주 변화, 4주 추이 스파크라인).
6. **질문 하나씩 보기** — GenRank.com이 실제로 물은 질문 4개 중 하나를 고르면 AI 6곳의 첫 추천 3곳, 인용 도메인, 4주 중 언급 횟수, 답변 일부, 질문별 4주 최다 언급 브랜드를 보여 줍니다.
7. **지역별 차이 — 대한민국 지도 히트맵** — 카페·베이커리와 치과에서 대한민국 시도 지도 위에 부산·대구·대전·인천·제주(시도 경계)·수원(경기도 안 점) 6개 지역을 히트맵으로 칠합니다. 지표 토글로 `1위 브랜드 언급 횟수` → `AI 첫 추천 일치도` → `4주 언급 총횟수`를 바꾸고, 4단계 색 범례(단국대 Basic System 103 블루 `#B9D9EB → #69B3E7 → #0072CE → #003594`, 미수집 Cool Gray `#E5E7EB`)와 지역별 수치 라벨·호버 툴팁을 보여 줍니다. 지도의 지역을 클릭(탭)하면 데스크톱에서는 오른쪽, 모바일에서는 지도 아래 상세 패널이 그 지역의 AI 6곳별 첫 추천·인용 도메인으로 바뀝니다.

화면 구성·타이포·여백은 Toss Design System 시각 원칙을 참고했고, 색상 변수는 단국대학교 디자인 표준 편람 `Basic System 103` 전용색상(Pantone 661 C `#003594` 중심, 보조 블루·그린 `#78BE20`·레드 `#DA291C`·앰버 `#F2A900`·골드 `#B4975A`·쿨그레이)을 씁니다.

---

## 4. 로컬에서 실행하기

필요: Node.js 20.9 이상(Next.js 16.5.3 기준, Node 22.14에서 검증), npm.

```bash
git clone https://github.com/Kind-KS/genrank-ai-advisor.git
cd genrank-ai-advisor
npm install
cp .env.example .env.local
# .env.local 파일에 본인 GenRank API 키를 넣습니다.
#   GENRANK_API_KEY=grk_...
# 키는 https://www.genrank.com/api-key 에서 무료로 발급받습니다.
npm run dev          # http://localhost:3000
```

프로덕션 빌드로 확인할 때:

```bash
npm run build
npm start            # http://localhost:3000
```

테스트:

```bash
npm test             # 분석 로직 단위 테스트 14개 (Node 내장 테스트 러너)
# 선택: 서버를 띄운 상태에서 브라우저 동작 점검 (Playwright 필요)
python3 tests/ui_verify.py http://127.0.0.1:3000
# 연관분석 네트워크 차트 전용 검증 (데스크톱 1280 · 모바일 390, 스크린샷 downloads/)
python3 tests/network_verify.py https://genrank-ai-advisor.vercel.app
```

스냅샷 폴백을 다시 만들 때(비공개 원본 스냅샷이 있을 때만):

```bash
node scripts/build-seed.mjs --raw ../genrank-raw-backup/raw/2026-12-21
```

### 환경변수

| 이름 | 필수 | 설명 |
| --- | --- | --- |
| `GENRANK_API_KEY` | 예 | GenRank API v2 키. 서버에서만 읽습니다. Vercel Project Settings → Environment Variables에 Production·Preview용으로 넣습니다. |

---

## 5. Vercel Hobby 배포 메모

1. Vercel에서 이 GitHub 저장소를 Import합니다(Framework Preset: Next.js, 별도 빌드 설정 없음).
2. Environment Variables에 `GENRANK_API_KEY`를 추가한 뒤 Deploy합니다.
3. 배포 후 `GET /api/health`가 `{"ok":true,...,"apiKeyConfigured":true}`를 돌려주는지 확인합니다.
4. 처음 한 번 각 카테고리 `/api/insight/{key}`를 열어 엣지 캐시를 채워 두면 첫 방문자도 빠르게 보고 분당 한도 여유를 지킬 수 있습니다.

배포 주소는 <https://genrank-ai-advisor.vercel.app>입니다. Vercel Hobby에 `Kind-KS/genrank-ai-advisor`를 Import하고 Environment Variables에 `GENRANK_API_KEY`를 Production·Preview용으로 넣어 Deploy했습니다. `main`에 푸시하면 같은 프로젝트로 자동 재배포됩니다.

2026-12-21 기준 `GET /api/health`가 `{"ok":true,...,"apiKeyConfigured":true}`를 돌려주고, 6개 카테고리 `/api/insight/{key}`가 측정 주 2026-12-20 실데이터로 응답합니다(폴백 배너 없음, 엣지 캐시 워밍 완료).

---

## 6. 저장소 구조

```
app/
  layout.jsx, page.jsx, globals.css, icon.svg
  api/
    health/route.js
    insight/[category]/route.js
    question/[slug]/route.js
    regional/[category]/route.js
components/
  AdvisorApp.jsx          # 클라이언트 상태·데이터 호출·로딩/오류 처리
  InsightSections.jsx     # 판독 요약·AI 차이·인용·4주 흐름·질문·지역·푸터
  AssociationNetwork.jsx  # 연관분석 네트워크 그래프(SVG)·모드 탭·연결 상세 패널
lib/
  config.js               # 큐레이션 카테고리·지역(지도 매핑 mapId 포함), AI 패널 순서, 출처 유형 한글명
  genrank.js              # GenRank API v2 서버 클라이언트(메모리 캐시·오류 변환)
  analyze.js              # 순수 분석 함수(합의·언급 비율·인용 성향·4주 변동·지역 히트맵 수치·연관 네트워크)
  heatmap.js              # 지역 히트맵 지표 3종·4단계 색 스케일·범례 계산
  korea-map.js            # 대한민국 17개 시도 SVG 경로(Natural Earth 단순화)·수원시 점 좌표
  format.js, seed.js
data/
  seed.json               # API 오류 전용 파생 스냅샷(6개 카테고리, 2026-12-21)
scripts/
  build-seed.mjs          # 원본 스냅샷 → data/seed.json 생성
  build-korea-map.py      # Natural Earth GeoJSON → lib/korea-map.js 생성
tests/
  analyze.test.mjs        # npm test
  ui_verify.py            # Playwright 화면·흐름 점검(선택)
  network_verify.py       # 연관분석 네트워크 차트 데스크톱·모바일 검증(선택)
LICENSE
README.md
```

---

## 7. 심사 기준 대응

| 심사 항목 | 이 서비스에서 확인되는 것 |
| --- | --- |
| 데이터 활용 (25) | 핵심 결과가 `/api/insight`·`/api/question`·`/api/regional`에서 GenRank API를 직접 호출해 나옵니다. 순위 변화·AI 서비스별 차이·지역(지도 히트맵)·출처 네 갈래를 모두 씁니다. 측정 주(2026-12-20), 방법론 버전(7.2), `출처: GenRank.com`을 화면에 적습니다. |
| 문제와 사용자 (20) | README 첫 문단과 첫 화면이 대상·상황·얻는 것을 말합니다. 측정 주가 바뀌면 값이 갱신되어 다시 열 이유가 보입니다. |
| 완성도 (25) | 로컬 프로덕션 빌드(`npm run build && npm start`)와 실서버에서 로그인 없이 처음부터 끝까지 동작하도록 만들었고, 2026-12-21 실서버 Playwright 점검 63/63(기본 화면)과 120/120(연관분석 네트워크, 데스크톱 1280·모바일 390)을 통과했습니다. 로딩·빈 결과·질문/지역 오류·API 한도 오류·키 미설정을 각각 안내합니다. 모바일 390px에서 가로 넘침이 없고 지역 지도는 지도 상단·상세 하단, 연관분석 네트워크는 차트 상단·상세 패널 하단으로 쌓입니다. |
| 독창성 (20) | 순위표 재출력이나 검색창이 아니라, "AI 6곳이 왜 갈렸는가"를 언급 비율·인용 출처 유형·4주 변동·지역 지도 히트맵·연관분석 네트워크로 엮어 판독문으로 보여 줍니다. |
| 기술 품질 (10) | 순수 분석 로직(`lib/analyze.js`·`lib/heatmap.js`)과 서버 클라이언트(`lib/genrank.js`)를 분리했고 단위 테스트 14개가 있습니다. 외부 지도 키·CDN 없이 저장소 안의 Natural Earth 기반 SVG 경로로 그립니다. 서버 메모리 캐시 + 엣지 캐시(부분 실패 응답은 `no-store`)로 호출 한도 안에 머무르며, 키는 환경변수로만 읽습니다. |

---

## 8. 한계와 다음 단계

- 카테고리는 소비자 관심이 높은 6개만 다룹니다. GenRank.com의 전체 622개 한국어 카테고리를 검색하는 순위표가 아닙니다.
- `matrix`의 언급 비율은 최근 4주 답변 기준이고, 주간 순위(`rankings`)는 주간 점수 기준입니다. 두 수치의 기간이 다르므로 같은 화면에서도 1위와 "최다 언급"이 다를 수 있습니다. 화면에 각각의 기간을 적었습니다.
- 지역별 질문은 GenRank.com이 측정하는 카페·베이커리와 치과에만 있습니다. 나머지 카테고리는 전국 단위만 측정합니다.
- 지도에 색이 칠해진 곳은 6개 지역뿐입니다. GenRank API v2에는 광역 17곳·시군구 67곳(카페 75곳·치과 73곳 지역 질문 공개)이 있지만, 분당 30건·하루 1,000건 호출 한도를 지키려고 6곳만 불러옵니다. 지도 경계는 단순화한 스타일라이즈드 SVG이며 법적 경계 자료가 아니고, 울릉도·독도·백령도 등 먼 섬은 생략했습니다.
- 폴백 스냅샷은 2026-12-21 수집분입니다. 이후 주가 바뀐 뒤 API 오류가 나면 스냅샷은 "측정 주 2026-12-20"임을 배너에 밝혀 표시합니다.
- 연관분석 네트워크는 상위 8개 브랜드·도메인만 그립니다. 나머지 브랜드·도메인 수치는 위 히트맵(상위 10개)과 인용 표에서 확인합니다.
- 다음 단계: 공모전 제출 페이지에 배포 URL(<https://genrank-ai-advisor.vercel.app>)과 첫 커밋 주소를 넣어 제출합니다.

---

## 9. 출처·권리·라이선스

### 데이터

- **데이터 출처**: GenRank API v2 — <https://www.genrank.com> (`Powered by GenRank`, `출처: GenRank.com`)
- GenRank.com 데이터의 원천 권리는 GenRank.com에 있습니다. 이 서비스는 GenRank.com 이용약관 제3조와 데이터 라이선스 규정에 따라 출처를 밝히고, 소비자 판독에 필요한 범위의 순위·인용·지역 비교만 보여 줍니다. 지수 전체나 상당 부분을 데이터베이스·사이트·데이터 상품으로 다시 배포하지 않습니다.
- AI 순위는 AI가 답변에서 브랜드를 언급한 횟수를 바탕으로 한 GenRank.com 지표이며, 제품의 품질·판매 순위가 아닙니다. GenRank.com이 특정 브랜드를 보증한다는 뜻이 아닙니다. `score`는 같은 카테고리·같은 주 안에서만 비교합니다.
- 측정 주는 한국 시간 일요일 00:00에 시작하는 주(`week_start`)입니다.

### 코드 라이선스

- **MIT License** · Copyright (c) 2026 Kind-KS — 전체 전문은 [`LICENSE`](./LICENSE)

### 디자인·색상 참고

- 화면 구성·타이포·여백·카드·세그먼트 스타일은 Toss Design System 시각 원칙(Ilbie/Toss-Design-Skill 자료)을 참고했습니다. Toss의 상표·로고·전용 서체 등 자산은 사용하지 않았습니다.
- 색상 팔레트는 단국대학교 디자인 표준 편람 `Basic System 103`(전용색상)을 CSS 변수로 옮겼습니다. 단국대학교의 로고·캐릭터(다산곰) 등 공식 자산은 사용하지 않았습니다.
  - Primary: Pantone 661 C `#003594` (C100+M70+K10)
  - Sub Blue: Pantone 539 C `#00264B`, 285 C `#0072CE`, 299 C `#00A3E0`, 292 C `#69B3E7`, 290 C `#B9D9EB`
  - Status: Pantone 368 C `#78BE20`(상승·일치), 485 C `#DA291C`(하락·경고), 130 C `#F2A900`(주의), GOLD `#B4975A`
  - Neutral: Cool Gray 2 C `#D0D0CE`, 3 C `#C8C9C7`, 8 C `#888B8D`, 10 C `#63666A`

### 지도·지리 데이터

- **지도 경계**: Natural Earth — Admin 1 – States, Provinces (1:10m), <https://www.naturalearthdata.com/> · **퍼블릭 도메인**(출처 표기는 의무가 아니지만 화면 푸터와 지도 카드에 적었습니다). `scripts/build-korea-map.py`가 대한민국 17개 시도만 추려 약 0.6km 단위로 단순화하고 등장방형 투영(위도 36° 보정)으로 SVG 경로를 만듭니다. 울릉도·독도·백령도 등 먼 섬은 생략했습니다.
- 외부 지도 키·타일 서버·런타임 CDN 없이 저장소에 들어 있는 SVG 경로로 그립니다.

### 오픈소스 라이브러리

| 이름 | 라이선스 | 쓰임 |
| --- | --- | --- |
| Next.js 16.5.3 | MIT License | 앱 라우터·서버 라우트·정적 자산 |
| React 19.3.1 / React DOM | MIT License | 클라이언트 UI |
| Pretendard (orioncactus) | SIL Open Font License 1.1 | 본문 글꼴(CDN 동적 서브셋) |

### 제작 도구

- 코드와 한국어 문안은 AI 코딩 어시스턴트(피클)의 도움으로 작성했고, 한국어 문안은 `humanizer-ko`(ko-1.3.0) 규칙을 참고해 다듬었습니다. GenRank API 스펙 확인·원본 데이터 수집·테스트·화면 점검은 실제 API 키와 로컬 도구(Node.js, Playwright)로 실행해 검증했습니다.
- AI 심사용 계정·로그인은 필요하지 않습니다.
