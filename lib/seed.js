// Bundled small snapshot of derived GenRank data (6 curated categories only).
// It is used ONLY when the live API call fails with a retryable error (429/5xx/timeout),
// so the page still renders and labels the fallback clearly.
import seed from "../data/seed.json";

export function getSeed() {
  return seed;
}
