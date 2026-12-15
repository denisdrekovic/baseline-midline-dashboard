export function mean(arr: number[]): number {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

export function median(arr: number[]): number {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function percentile(arr: number[], p: number): number {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = (p / 100) * (sorted.length - 1);
  const lower = Math.floor(idx);
  const frac = idx - lower;
  if (lower + 1 >= sorted.length) return sorted[lower];
  return sorted[lower] + frac * (sorted[lower + 1] - sorted[lower]);
}

export function sum(arr: number[]): number {
  return arr.reduce((a, b) => a + b, 0);
}

/** Consistent check for whether a farmer is above the Living Income Benchmark.
 *  The data field may use "Yes"/"Above" (string) or 1 (number) depending on the data source.
 *  Also checks income_category === "At or above LIB" when available. */
/** FPC membership is stored as "1.Yes" / "2.No" (baseline vocabulary); older files used "Yes". */
export function isFpcMember(v: string | number | null | undefined): boolean {
  if (typeof v === "number") return v === 1;
  return typeof v === "string" && /yes/i.test(v);
}

/** Training strings look like "1. Yes, Shubh Mint/ Tannager", "2. Yes, Other" or "3. No". */
export function hasTraining(v: string | null | undefined): boolean {
  return typeof v === "string" && v !== "" && !v.startsWith("3.") && !/^no$/i.test(v);
}

/** GAP adoption is a band ("0-40%", "40-70%", ">70", "Zero GAP practiced"); any band above zero counts. */
export function hasGapAdoption(v: string | null | undefined): boolean {
  return typeof v === "string" && v !== "" && v !== "No crops" && v !== "No answer" && v !== "Zero GAP practiced";
}

export function isAboveLIB(aboveLIB: string | number | undefined | null): boolean {
  if (typeof aboveLIB === "number") return aboveLIB === 1;
  if (typeof aboveLIB === "string") return aboveLIB === "Yes" || aboveLIB === "Above" || aboveLIB === "At or above LIB";
  return false;
}

/** Leading score of a women's Likert answer ("3. Has equal influence with others" → 3). */
export function womenItemScore(v: unknown): number | null {
  if (typeof v === "number") return isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  const m = v.match(/^(\d)/);
  return m ? parseInt(m[1], 10) : null;
}

/** The analyst's women_empowerment rule for item womenQ<qNumber> (1-based, N7 to N14): influence
 *  items count at "equal" or more (>= 3), community involvement (Q6, 1 = most involved) at
 *  "somewhat" or more (<= 3), economic freedom (Q8) only at "significant" or "complete" (>= 4). */
export function isWomenItemPositive(qNumber: number, v: unknown): boolean {
  const score = womenItemScore(v);
  if (score == null) return false;
  if (qNumber === 6) return score <= 3;
  if (qNumber === 8) return score >= 4;
  return score >= 3;
}

/** Hours from a women's time-use answer. Baseline answers are bucket labels ("2. 2 to less than
 *  4 hours"), midline answers carry the bucket midpoint first ("2.5 hours (2 to less than 3 hours)");
 *  a "to less than" bucket becomes its midpoint, "N hours or more" N + 1, "Not applicable" 0. */
export function parseWomenHours(val: string | number | null | undefined): number | null {
  if (val == null || val === "") return null;
  if (typeof val === "number") return isFinite(val) ? val : null;
  if (/^\d+(\.\d+)? hours/.test(val)) return parseFloat(val);
  const bucket = val.replace(/^\d+\.\s*/, "");
  if (/not applicable/i.test(bucket)) return 0;
  const range = bucket.match(/(\d+)\s*to less than\s*(\d+)/i);
  if (range) return (Number(range[1]) + Number(range[2])) / 2;
  const lessThan = bucket.match(/less than\s*(\d+)/i);
  if (lessThan) return Number(lessThan[1]) / 2;
  const orMore = bucket.match(/(\d+)\s*hours? or more/i);
  if (orMore) return Number(orMore[1]) + 1;
  const num = parseFloat(val);
  return Number.isNaN(num) ? null : num;
}
