/**
 * Comparison Insights Engine
 *
 * Generates local, rule-based descriptions of multi-scenario comparison results:
 * what each scenario assumes, what it yields and where it differs from Business
 * as Usual. No API calls, no recommendations — all text is computed from the
 * scenario engine output.
 */

import type {
  LIBScenarioParams,
  LIBScenarioResult,
  YearlyResult,
  ModeledCrop,
  CropLever,
} from "./libScenarioEngine";
import { LEVER_CROPS, MAX_T2_FARMERS, BASELINE_YEAR } from "./libScenarioEngine";
import { formatPercent, formatUSD, formatNumber } from "./formatters";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ComparisonInsight {
  id: string;
  title: string;
  description: string;
  category: "winner" | "delta" | "risk" | "assumption";
  severity: "high" | "medium" | "low";
  scenarioName?: string;
  metric?: string;
  value?: number;
  delta?: number;
}

export interface ComparisonInsights {
  /** The scenario with the highest programme share above LIB in the target year */
  highestShare: ComparisonInsight;
  keyDeltas: ComparisonInsight[];
  riskFactors: ComparisonInsight[];
  /** One card per scenario: its lever settings and what they yield */
  assumptions: ComparisonInsight[];
  summary: string;
}

interface ScenarioWithResult {
  params: LIBScenarioParams;
  result: LIBScenarioResult;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function findBAU(results: ScenarioWithResult[]): ScenarioWithResult | undefined {
  return results.find((r) => r.params.name === "Business as Usual");
}

function nonBAU(results: ScenarioWithResult[]): ScenarioWithResult[] {
  return results.filter((r) => r.params.name !== "Business as Usual");
}

/** Check if trajectory is improving, flat, or declining in the last 3 data points */
function trajectoryDirection(
  yearlyResults: YearlyResult[],
  metric: keyof YearlyResult
): "improving" | "flat" | "declining" {
  if (yearlyResults.length < 3) return "flat";
  const last3 = yearlyResults.slice(-3).map((yr) => Number(yr[metric]));
  const trend = last3[2] - last3[0];
  if (Math.abs(trend) < 0.5) return "flat";
  return trend > 0 ? "improving" : "declining";
}

const CROP_LABEL: Record<ModeledCrop, string> = {
  mint: "mint", rice: "rice", potato: "potato", wheat: "wheat", mustard: "mustard",
};

function signed(v: number): string {
  return `${v > 0 ? "+" : ""}${v}%`;
}

function cropLeverText(crop: ModeledCrop, c: CropLever): string | null {
  const parts: string[] = [];
  if (c.yieldChange !== 0) parts.push(`yield ${signed(c.yieldChange)}`);
  if (c.priceChange !== 0) parts.push(`price ${signed(c.priceChange)}`);
  if (c.costChange !== 0) parts.push(`cost ${signed(c.costChange)}`);
  if (c.acreageChange !== 0) parts.push(`area ${signed(c.acreageChange)}`);
  return parts.length > 0 ? `${CROP_LABEL[crop]} ${parts.join(", ")}` : null;
}

/** The lever settings a scenario assumes, as a sentence fragment */
export function summarizeLevers(params: LIBScenarioParams): string {
  const parts: string[] = [];
  const cropParts = LEVER_CROPS.map((crop) => cropLeverText(crop, params.crops[crop])).filter((p): p is string => p != null);
  if (cropParts.length > 0) parts.push(cropParts.join("; "));
  if (params.otherOnFarmChange !== 0) parts.push(`other on-farm income ${signed(params.otherOnFarmChange)}`);
  if (params.offFarmChange !== 0) parts.push(`off-farm income ${signed(params.offFarmChange)}`);
  const t2Total = Object.values(params.t2YearlyIntake).reduce((a, b) => a + b, 0);
  parts.push(
    t2Total > MAX_T2_FARMERS
      ? `${formatNumber(t2Total)} T-2 intake (capped at ${formatNumber(MAX_T2_FARMERS)})`
      : `${formatNumber(t2Total)} T-2 intake`,
  );
  const offboarded = Object.values(params.t1Offboarding ?? {}).reduce((a, b) => a + b, 0);
  if (params.includeT1Legacy && offboarded > 0) parts.push(`${formatNumber(offboarded)} T-1 farmers offboarded to Legacy`);
  if (params.cropTenureRamps) parts.push("custom T-2 tenure ramps");
  return parts.join("; ");
}

/** Find which crop differs most from BAU in a scenario */
function topCropDelta(
  scenario: LIBScenarioResult,
  bau: LIBScenarioResult
): { crop: string; delta: number } | null {
  let best: { crop: string; delta: number } | null = null;
  for (const sc of scenario.cropContributions) {
    const bc = bau.cropContributions.find((c) => c.crop === sc.crop);
    if (!bc || bc.growerCount === 0) continue;
    const delta = sc.projectedIncome - bc.projectedIncome;
    if (!best || Math.abs(delta) > Math.abs(best.delta)) {
      best = { crop: sc.crop, delta };
    }
  }
  return best;
}

// ─── Main Function ────────────────────────────────────────────────────────────

export function generateComparisonInsights(
  results: ScenarioWithResult[]
): ComparisonInsights {
  const bau = findBAU(results);
  const others = nonBAU(results);
  const bauSummary = bau?.result.summary;
  const targetYear = results[0]?.params.targetYear ?? BASELINE_YEAR;
  const anchorYear = results[0]?.params.anchorYear ?? BASELINE_YEAR;

  // ── 1. Highest share above LIB ──
  let bestName = "Business as Usual";
  let bestPct = bauSummary?.totalPctAboveLIB ?? 0;
  let bestDelta = 0;

  for (const sr of others) {
    const pct = sr.result.summary.totalPctAboveLIB;
    if (pct > bestPct) {
      bestPct = pct;
      bestName = sr.params.name;
      bestDelta = pct - (bauSummary?.totalPctAboveLIB ?? 0);
    }
  }

  const bestSR = results.find((r) => r.params.name === bestName);
  const bestLevers = bestSR ? summarizeLevers(bestSR.params) : "";
  const bestMoved = bestSR ? bestSR.result.summary.totalMovedAboveLIB : 0;

  const highestShare: ComparisonInsight = {
    id: "highest-share",
    title: `Highest share above LIB in ${targetYear}`,
    description:
      bestName === "Business as Usual"
        ? `No scenario reaches a higher programme share above LIB than Business as Usual (${formatPercent(bestPct)} in ${targetYear}).`
        : `${bestName} reaches ${formatPercent(bestPct)} of programme households above LIB in ${targetYear}, ${bestDelta.toFixed(1)} percentage points above Business as Usual, with ${formatNumber(bestMoved)} households moved above the benchmark since ${anchorYear}. It assumes ${bestLevers}.`,
    category: "winner",
    severity: "high",
    scenarioName: bestName,
    metric: "totalPctAboveLIB",
    value: bestPct,
    delta: bestDelta,
  };

  // ── 2. Key Deltas ──
  const keyDeltas: ComparisonInsight[] = [];
  const metrics: { key: keyof YearlyResult; label: string; fmt: (v: number) => string }[] = [
    { key: "totalPctAboveLIB", label: "% Above LIB", fmt: (v) => formatPercent(v, 1) },
    { key: "totalAvgIncome", label: "Avg Income", fmt: (v) => formatUSD(v) },
    { key: "totalAvgLIBGap", label: "Avg LIB Gap", fmt: (v) => formatUSD(v) },
    { key: "totalMovedAboveLIB", label: `Moved Above LIB since ${anchorYear}`, fmt: (v) => formatNumber(v) },
    { key: "t1PctAboveLIB", label: "T1 % Above LIB", fmt: (v) => formatPercent(v, 1) },
    { key: "t2PctAboveLIB", label: "T2 % Above LIB", fmt: (v) => formatPercent(v, 1) },
  ];

  type Delta = { name: string; metric: string; metricKey: string; delta: number; value: number; absDelta: number; fmt: (v: number) => string };
  const allDeltas: Delta[] = [];

  for (const sr of others) {
    for (const m of metrics) {
      const val = Number(sr.result.summary[m.key]);
      const bauVal = bauSummary ? Number(bauSummary[m.key]) : 0;
      const delta = val - bauVal;
      allDeltas.push({
        name: sr.params.name,
        metric: m.label,
        metricKey: m.key,
        delta,
        value: val,
        absDelta: Math.abs(delta),
        fmt: m.fmt,
      });
    }
  }

  // Top 5 by absolute delta
  allDeltas.sort((a, b) => b.absDelta - a.absDelta);
  for (const d of allDeltas.slice(0, 5)) {
    if (d.absDelta < 0.01) continue;
    const direction = d.delta > 0 ? "+" : "";
    keyDeltas.push({
      id: `delta-${d.name}-${d.metricKey}`,
      title: `${d.metric}: ${d.name}`,
      description: `${d.name} reaches ${d.fmt(d.value)} in ${targetYear}, ${direction}${d.fmt(d.delta)} against Business as Usual.`,
      category: "delta",
      severity: d.absDelta > 10 ? "high" : d.absDelta > 3 ? "medium" : "low",
      scenarioName: d.name,
      metric: d.metric,
      value: d.value,
      delta: d.delta,
    });
  }

  // ── 3. Points to note (descriptive) ──
  const riskFactors: ComparisonInsight[] = [];

  for (const sr of others) {
    const s = sr.result.summary;

    if (bauSummary && s.t2PctAboveLIB < bauSummary.t2PctAboveLIB) {
      riskFactors.push({
        id: `risk-t2-below-bau-${sr.params.name}`,
        title: "T2 share below Business as Usual",
        description: `${sr.params.name} has ${formatPercent(s.t2PctAboveLIB)} of T2 farmers above LIB in ${targetYear}, ${(bauSummary.t2PctAboveLIB - s.t2PctAboveLIB).toFixed(1)} percentage points below the Business as Usual figure.`,
        category: "risk",
        severity: "high",
        scenarioName: sr.params.name,
      });
    }

    if (bauSummary && s.totalAvgLIBGap > bauSummary.totalAvgLIBGap) {
      riskFactors.push({
        id: `risk-gap-widening-${sr.params.name}`,
        title: "Wider LIB gap than Business as Usual",
        description: `${sr.params.name} leaves an average gap of ${formatUSD(s.totalAvgLIBGap)} among households below LIB in ${targetYear}, ${formatUSD(s.totalAvgLIBGap - bauSummary.totalAvgLIBGap)} wider than Business as Usual.`,
        category: "risk",
        severity: "medium",
        scenarioName: sr.params.name,
      });
    }

    const dir = trajectoryDirection(sr.result.yearlyResults, "totalPctAboveLIB");
    if (dir === "declining") {
      riskFactors.push({
        id: `risk-declining-${sr.params.name}`,
        title: "Share above LIB falls in the last three years",
        description: `${sr.params.name} shows a lower % of programme households above LIB in ${targetYear} than two years earlier, so the projection does not hold its earlier level over the full period.`,
        category: "risk",
        severity: "medium",
        scenarioName: sr.params.name,
      });
    }

    const extremeCrops = LEVER_CROPS.filter((crop) => {
      const c = sr.params.crops[crop];
      return Math.abs(c.yieldChange) > 40 || Math.abs(c.priceChange) > 40;
    });
    if (extremeCrops.length > 0) {
      const names = extremeCrops.map((c) => CROP_LABEL[c]).join(", ");
      riskFactors.push({
        id: `risk-extreme-${sr.params.name}`,
        title: "Yield or price change above 40%",
        description: `${sr.params.name} assumes a yield or price change above 40% for ${names}, outside the range the other scenarios use.`,
        category: "risk",
        severity: "low",
        scenarioName: sr.params.name,
      });
    }
  }

  // ── 4. What each scenario assumes and yields ──
  const assumptions: ComparisonInsight[] = results.map((sr) => {
    const s = sr.result.summary;
    const cd = bau && sr !== bau ? topCropDelta(sr.result, bau.result) : null;
    const cropNote = cd && Math.abs(cd.delta) >= 1
      ? ` The largest per-crop difference from Business as Usual is ${CROP_LABEL[cd.crop as ModeledCrop] ?? cd.crop} at ${cd.delta > 0 ? "+" : ""}${formatUSD(cd.delta)} per T1 grower.`
      : "";
    return {
      id: `assumption-${sr.params.name}`,
      title: sr.params.name,
      description: `Assumes ${summarizeLevers(sr.params)}. By ${targetYear} it yields ${formatPercent(s.totalPctAboveLIB)} of programme households above LIB (${formatNumber(s.totalAboveLIB)} of ${formatNumber(s.totalFarmers)}), an average income of ${formatUSD(s.totalAvgIncome)} and ${formatNumber(s.totalMovedAboveLIB)} households moved above since ${anchorYear}.${cropNote}`,
      category: "assumption",
      severity: "low",
      scenarioName: sr.params.name,
    };
  });

  // ── 5. Summary ──
  const summary = buildSummary(highestShare, keyDeltas, riskFactors, results.length, targetYear);

  return { highestShare, keyDeltas, riskFactors, assumptions, summary };
}

function buildSummary(
  best: ComparisonInsight,
  deltas: ComparisonInsight[],
  risks: ComparisonInsight[],
  count: number,
  targetYear: number,
): string {
  const parts: string[] = [];
  parts.push(`Across the ${count} scenarios compared, ${best.scenarioName || "Business as Usual"} has the highest programme share above LIB in ${targetYear}, at ${formatPercent(best.value ?? 0)}`);
  if (best.delta && best.delta > 0) {
    parts.push(`, ${best.delta.toFixed(1)} percentage points above Business as Usual.`);
  } else {
    parts.push(".");
  }

  if (deltas.length > 0) {
    const top = deltas[0];
    parts.push(` The largest difference from Business as Usual is in ${top.metric} for ${top.scenarioName}.`);
  }

  if (risks.length > 0) {
    parts.push(` ${risks.length} point${risks.length > 1 ? "s" : ""} to note ${risks.length > 1 ? "are" : "is"} listed below.`);
  }

  parts.push(" Each scenario's lever settings and results are listed under Scenario assumptions.");

  return parts.join("");
}
