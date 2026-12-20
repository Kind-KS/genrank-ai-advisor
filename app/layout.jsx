import "./globals.css";

export const metadata = {
  title: "AI 추천 판독기 — 소비자용 AI 6곳 추천 비교 | GenRank 공모전 0039",
  description:
    "은행·신용카드·보험·외식 프랜차이즈·카페·치과에서 AI 6곳(GPT-6 Luna, Naver AI Briefing, Claude Haiku 5.5, Gemini 3.5 Flash-Lite, Google AI Overviews, Naver AI Tab)이 누구를 추천했는지, 인용 출처와 4주 순위 변동, 지역 차이까지 비교해 읽는 서비스. 출처: GenRank.com",
  applicationName: "AI 추천 판독기",
  authors: [{ name: "Kind-KS" }],
  keywords: ["GenRank", "AI 추천", "AI 브랜드 순위", "소비자 추천", "GenRank API"],
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#003594",
};

export default function RootLayout({ children }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
