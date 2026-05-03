/**
 * Fuzzy name matching for Indian names using Jaro-Winkler similarity
 * plus token-based matching to handle different name orderings.
 * Returns a score from 0–100.
 */

const HONORIFICS = /\b(SHRI|SMT|SH|SRIMATI|DR|MR|MRS|MS|KUMAR|KUMARI|LATE|M\/S|SRI|KUM|COL|PROF|CAPT|ADV)\b\.?/g;

/** Normalise Indian name — uppercase, strip honorifics, collapse spaces */
export function normalizeName(name: string): string {
  return name
    .toUpperCase()
    .replace(HONORIFICS, "")
    .replace(/[^A-Z ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Jaro string similarity (0–1) */
function jaro(s1: string, s2: string): number {
  if (s1 === s2) return 1;
  if (!s1.length || !s2.length) return 0;

  const matchDist = Math.floor(Math.max(s1.length, s2.length) / 2) - 1;
  const s1m = new Array(s1.length).fill(false);
  const s2m = new Array(s2.length).fill(false);

  let matches = 0;
  for (let i = 0; i < s1.length; i++) {
    const lo = Math.max(0, i - matchDist);
    const hi = Math.min(i + matchDist + 1, s2.length);
    for (let j = lo; j < hi; j++) {
      if (!s2m[j] && s1[i] === s2[j]) {
        s1m[i] = s2m[j] = true;
        matches++;
        break;
      }
    }
  }
  if (!matches) return 0;

  let trans = 0;
  let k = 0;
  for (let i = 0; i < s1.length; i++) {
    if (s1m[i]) {
      while (!s2m[k]) k++;
      if (s1[i] !== s2[k]) trans++;
      k++;
    }
  }

  return (matches / s1.length + matches / s2.length + (matches - trans / 2) / matches) / 3;
}

/** Jaro-Winkler similarity (0–1, boosted for common prefix up to 4 chars) */
function jaroWinkler(s1: string, s2: string, p = 0.1): number {
  const j = jaro(s1, s2);
  let prefix = 0;
  const limit = Math.min(4, s1.length, s2.length);
  for (let i = 0; i < limit; i++) {
    if (s1[i] === s2[i]) prefix++;
    else break;
  }
  return j + prefix * p * (1 - j);
}

/**
 * Token-set matching: finds best individual token pairings regardless of order.
 * Handles "RAVI KUMAR SHARMA" ↔ "SHARMA RAVI KUMAR" perfectly.
 */
function tokenSetScore(n1: string, n2: string): number {
  const t1 = n1.split(" ").filter(Boolean);
  const t2 = n2.split(" ").filter(Boolean);
  if (!t1.length || !t2.length) return 0;

  let totalBest = 0;
  for (const tok of t1) {
    const best = Math.max(...t2.map((t) => jaroWinkler(tok, t)));
    totalBest += best;
  }
  return totalBest / Math.max(t1.length, t2.length);
}

/**
 * nameMatchScore: returns 0–100.
 * Uses max of full Jaro-Winkler and token-set score so both ordering
 * variants and minor OCR/typo differences are handled.
 */
export function nameMatchScore(submitted: string, fromApi: string): number {
  const n1 = normalizeName(submitted);
  const n2 = normalizeName(fromApi);
  if (!n1 || !n2) return 0;

  const full  = jaroWinkler(n1, n2);
  const token = tokenSetScore(n1, n2);
  return Math.round(Math.max(full, token) * 100);
}
