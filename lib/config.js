// Shared curation and labels for the AI 추천 판독기 (GenRank 공모전 개발 트랙 0039).

export const SERVICE_NAME = "AI 추천 판독기";
export const SERVICE_TAGLINE = "소비자용 AI 6곳 추천 판독기";
export const PARTICIPANT_NO = "0039";
export const ATTRIBUTION = "출처: GenRank.com";
export const GENRANK_URL = "https://www.genrank.com";
export const REPO_URL = "https://github.com/Kind-KS/genrank-ai-advisor";

export const DEFAULT_CATEGORY = "services-financial-banks";

// Six consumer categories with enough depth for a full read (ranks, 4-week answers,
// citations, questions). Two of them also have regional questions.
export const CURATED_CATEGORIES = [
  {
    key: "services-financial-banks",
    tab: "은행·뱅킹",
    name: "은행 및 뱅킹",
    blurb: "예적금·주거래·모임통장",
    regional: false,
  },
  {
    key: "services-financial-creditcards",
    tab: "신용카드",
    name: "신용카드",
    blurb: "혜택·트래블·첫 카드",
    regional: false,
  },
  {
    key: "services-financial-insurance",
    tab: "보험",
    name: "보험",
    blurb: "자동차·암·어린이보험",
    regional: false,
  },
  {
    key: "services-restaurant-brands",
    tab: "외식 프랜차이즈",
    name: "외식 프랜차이즈",
    blurb: "치킨·햄버거·떡볶이·피자",
    regional: false,
  },
  {
    key: "places-cafes",
    tab: "카페·베이커리",
    name: "카페 및 베이커리",
    blurb: "프랜차이즈 카페와 지역 카페",
    regional: true,
  },
  {
    key: "services-health-dental",
    tab: "치과",
    name: "치과",
    blurb: "대학병원·임플란트·지역 치과",
    regional: true,
  },
];

export const CURATED_CATEGORY_KEYS = CURATED_CATEGORIES.map((c) => c.key);
export const CURATED_BY_KEY = Object.fromEntries(
  CURATED_CATEGORIES.map((c) => [c.key, c])
);

// Curated regions for regional questions (published for 카페·베이커리 and 치과).
// `mapId` matches the SVG map data (lib/korea-map.js): sido regions use their province
// shape; `gg-suwon` is a sigungu inside Gyeonggi, drawn as a point on the map.
export const CURATED_REGIONS = [
  { slug: "busan", name: "부산광역시", shortName: "부산", level: "sido", mapId: "busan", mapKind: "shape" },
  { slug: "daegu", name: "대구광역시", shortName: "대구", level: "sido", mapId: "daegu", mapKind: "shape" },
  { slug: "daejeon", name: "대전광역시", shortName: "대전", level: "sido", mapId: "daejeon", mapKind: "shape" },
  { slug: "incheon", name: "인천광역시", shortName: "인천", level: "sido", mapId: "incheon", mapKind: "shape" },
  { slug: "jeju", name: "제주특별자치도", shortName: "제주", level: "sido", mapId: "jeju", mapKind: "shape" },
  { slug: "gg-suwon", name: "수원시", shortName: "수원", level: "sigungu", mapId: "suwon", mapKind: "point" },
];

// Source types used by GenRank.com /categories/{key}/citations and /sources.
export const SOURCE_TYPE_LABELS = {
  portal: "포털",
  social: "소셜·영상",
  community: "커뮤니티",
  directory: "디렉터리·지도",
  shopping: "쇼핑",
  media: "언론·미디어",
  reference: "참고자료",
  public: "공공",
  other: "기타",
};

export const INTENT_LABELS = {
  best: "추천·비교",
  compare: "비교",
  choose: "선택",
  transactional: "가입·거래",
};

// Canonical AI panel order (weight descending) from GenRank /models?language=ko.
export const MODEL_ORDER = [
  "openai/gpt-6-luna",
  "serpapi/naver-ai-overview",
  "anthropic/claude-haiku-5.5",
  "google/gemini-3.5-flash-lite",
  "serpapi/google-ai-overview",
  "serpapi/naver-ai-mode",
];

export const MODEL_SHORT_LABELS = {
  "openai/gpt-6-luna": "GPT-6 Luna",
  "serpapi/naver-ai-overview": "Naver AI Briefing",
  "anthropic/claude-haiku-5.5": "Claude Haiku 5.5",
  "google/gemini-3.5-flash-lite": "Gemini 3.5 Flash-Lite",
  "serpapi/google-ai-overview": "Google AI Overviews",
  "serpapi/naver-ai-mode": "Naver AI Tab",
};

export const MODEL_PROVIDERS = {
  "openai/gpt-6-luna": "OpenAI",
  "serpapi/naver-ai-overview": "Naver",
  "anthropic/claude-haiku-5.5": "Anthropic",
  "google/gemini-3.5-flash-lite": "Google",
  "serpapi/google-ai-overview": "Google",
  "serpapi/naver-ai-mode": "Naver",
};

export const MODEL_KOREAN_HINTS = {
  "openai/gpt-6-luna": "OpenAI",
  "serpapi/naver-ai-overview": "네이버 AI 브리핑",
  "anthropic/claude-haiku-5.5": "Anthropic Claude",
  "google/gemini-3.5-flash-lite": "Google Gemini",
  "serpapi/google-ai-overview": "구글 AI 개요",
  "serpapi/naver-ai-mode": "네이버 AI탭",
};

export const MODEL_COLORS = {
  "openai/gpt-6-luna": "#003594",
  "serpapi/naver-ai-overview": "#0072CE",
  "anthropic/claude-haiku-5.5": "#00A3E0",
  "google/gemini-3.5-flash-lite": "#69B3E7",
  "serpapi/google-ai-overview": "#00264B",
  "serpapi/naver-ai-mode": "#B4975A",
};

export const CACHE_SECONDS = 60 * 60 * 6; // 6h edge cache; index updates weekly (Sunday KST)
export const CACHE_STALE_SECONDS = 60 * 60 * 24;
