/**
 * Comparative Chat Engine — generates AI-style responses about
 * baseline → midline progress, unadjusted differences between rounds, and what they do and do not show.
 *
 * Entirely local (no API calls). Analyses both rounds of data
 * and returns formatted markdown.
 */

import type { Farmer, ProjectGroup } from "@/lib/data/types";
import { isAboveLIB, isFpcMember, hasTraining, median } from "@/lib/utils/statistics";
import { formatMoney, formatDisplayMoney, moneyDiff, moneyPctChange, formatLibBenchmark, moneyCode, formatPercent, formatNumber, toDisplayMoney } from "@/lib/utils/formatters";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/* ── Context types for page/section-aware chat ── */

export type ChatPage = "dashboard" | "segments" | "farmers" | "analytics";
export type ChatSection = "overview" | "income" | "crops" | "women" | "sustainability" | "midline" | null;
export interface ChatContext {
  page: ChatPage;
  section?: ChatSection | null;
}

/* ── Methodology notes (appended to responses) ── */

// Built on demand so the money figures follow the display currency.
const methodology = (): Record<string, string> => ({
  lib: `**Living Income Benchmark (LIB):** Household net income at or above the round's own benchmark for a six-person household (baseline ${formatLibBenchmark("baseline")}/year, midline ${formatLibBenchmark("midline")}/year), scaled by household size. Counts the percentage of farmers whose total net income (crops + off-farm + livestock) meets or exceeds this threshold.`,
  wei: `**Women's empowerment score:** Count (0 to 8) of the eight household-influence items on which the woman respondent reports at least equal influence (at least some involvement for the community-activities item, significant or complete freedom for the economic-freedom item). N8, N9 and N14 were reworded in 2026, so the 2024 and 2026 scores are separate series and levels are read within a round, not across rounds.`,
  gap: `**GAP adoption:** Share of farmers whose reported practice-adoption band is 40-70% or above 70% of the practices asked. The practice list changed between rounds (31 generic practices in 2024, Tanager's 17 mint practices in 2026), so each round's level is read on its own and no change between rounds is computed.`,
  did: `**Unadjusted difference in differences (DiD):** (Treatment_midline − Treatment_baseline) − (Control_midline − Control_baseline), computed on group means from two survey samples of different composition with no randomized assignment. It describes how the group averages moved; the midline report's matched comparison, not this figure, estimates the programme effect.`,
  income: `**Income Methodology:** Net income = gross revenue − input costs, computed per crop then summed with off-farm and livestock income. All values in ${moneyCode()}, each round at its own exchange rate. Median used as primary central tendency to reduce outlier sensitivity.`,
  productivity: `**Productivity Index:** Normalized score (0–100) based on yield per acre across all cultivated crops, weighted by acreage. Higher = more productive relative to the sample distribution.`,
  resources: `**Resources Index:** Normalized score (0–100) combining farm size, input access (seeds, fertilizer, irrigation), and asset ownership. Higher = better resourced relative to the sample.`,
});

function methodologyBlock(...keys: string[]): string {
  const notes = keys.map((k) => methodology()[k]).filter(Boolean);
  if (!notes.length) return "";
  return `\n\n---\n*📐 Methodology:*\n${notes.map((n) => `> ${n}`).join("\n>\n")}`;
}

/* ── helpers ── */

function avg(arr: number[]): number {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

function med(arr: number[]): number {
  return arr.length ? median(arr) : 0;
}

function pctPt(a: number, b: number): string {
  const d = b - a;
  return `${d > 0 ? "+" : ""}${d.toFixed(1)}pp`;
}

function pctChg(a: number, b: number): string {
  if (!a) return "n/a";
  const d = ((b - a) / Math.abs(a)) * 100;
  return `${d > 0 ? "+" : ""}${d.toFixed(1)}%`;
}

/** Baseline and midline USD amounts shown in the display currency, each at its own round's rate */
function fmtB(v: number): string {
  return formatMoney(v, "baseline");
}
function fmtM(v: number): string {
  return formatMoney(v, "midline");
}

/** Percent change between rounds measured in the display currency */
function pctChgMoney(bUsd: number, mUsd: number): string {
  if (!bUsd) return "n/a";
  const d = moneyPctChange(bUsd, mUsd);
  return `${d > 0 ? "+" : ""}${d.toFixed(1)}%`;
}

function sign(v: number): string {
  return v > 0 ? "+" : "";
}

function getGroupFarmers(farmers: Farmer[], group: ProjectGroup): Farmer[] {
  return farmers.filter((f) => f.project === group);
}

function libPct(farmers: Farmer[]): number {
  if (!farmers.length) return 0;
  return (farmers.filter((f) => isAboveLIB(f.aboveLIB)).length / farmers.length) * 100;
}

function medianIncome(farmers: Farmer[]): number {
  const vals = farmers.map((f) => f.totalNetIncomeUsd).filter((v): v is number => v != null && isFinite(v));
  return med(vals);
}

function avgIncome(farmers: Farmer[]): number {
  const vals = farmers.map((f) => f.totalNetIncomeUsd).filter((v): v is number => v != null && isFinite(v));
  return avg(vals);
}

function femaleLIBPct(farmers: Farmer[]): number {
  const females = farmers.filter((f) => f.gender === "Female");
  if (!females.length) return 0;
  return (females.filter((f) => isAboveLIB(f.aboveLIB)).length / females.length) * 100;
}

function weiScore(farmers: Farmer[]): number {
  const scores = farmers.map((f) => f.womenEmpowerment).filter((v): v is number => v != null && isFinite(v));
  return avg(scores);
}

function gapAdoptPct(farmers: Farmer[]): number {
  if (!farmers.length) return 0;
  return (farmers.filter((f) => f.practiceAdoption === "40-70%" || f.practiceAdoption === ">70").length / farmers.length) * 100;
}

function mintPracticeRate(farmers: Farmer[]): number {
  const vals = farmers.map((f) => f.practiceAdoptRateMint).filter((v): v is number => v != null && isFinite(v));
  return avg(vals);
}

function fpcPct(farmers: Farmer[]): number {
  if (!farmers.length) return 0;
  return (farmers.filter((f) => isFpcMember(f.fpcMember)).length / farmers.length) * 100;
}

function trainingPct(farmers: Farmer[]): number {
  if (!farmers.length) return 0;
  return (farmers.filter((f) => hasTraining(f.trainingParticipation)).length / farmers.length) * 100;
}

/** How a money change between rounds is measured, for the sentence that reports it */
function moneyBasis(): string {
  return moneyCode() === "INR" ? "in nominal rupees of each round" : "in US dollars at each round's exchange rate";
}

/* ── question routing ── */

type QuestionCategory =
  | "overview-progress"
  | "lib-impact"
  | "treatment-effect"
  | "income-analysis"
  | "women-impact"
  | "crop-performance"
  | "sustainability"
  | "recommendations"
  | "general";

function classifyQuestion(q: string): QuestionCategory {
  const lower = q.toLowerCase();
  if (lower.match(/lib|living.*income|above.*benchmark|threshold|poverty/)) return "lib-impact";
  if (lower.match(/overview|progress|summary|how.*doing|headline|key.*finding/)) return "overview-progress";
  if (lower.match(/treatment.*effect|did|diff.*diff|causal|impact|program.*work|intervention/)) return "treatment-effect";
  if (lower.match(/income|earn|revenue|wage|salary|off.?farm|median/)) return "income-analysis";
  if (lower.match(/women|gender|female|empower|wei|equality/)) return "women-impact";
  if (lower.match(/crop|mint|rice|potato|wheat|mustard|yield|acre|harvest/)) return "crop-performance";
  if (lower.match(/carbon|sustain|environment|pesticide|tree|electricity|green/)) return "sustainability";
  if (lower.match(/recommend|suggest|should|what.*next|strateg|priority|focus|where.*gaps?|largest gaps?/)) return "recommendations";
  return "general";
}

/* ── response generators ── */

function generateOverviewProgress(bFarmers: Farmer[], mFarmers: Farmer[]): string {
  const bLIB = libPct(bFarmers);
  const mLIB = libPct(mFarmers);
  const bMed = medianIncome(bFarmers);
  const mMed = medianIncome(mFarmers);
  const bWEI = weiScore(bFarmers);
  const mWEI = weiScore(mFarmers);
  const bAdopt = gapAdoptPct(bFarmers);
  const mAdopt = gapAdoptPct(mFarmers);
  const panelN = matchPanel(bFarmers, mFarmers).length;

  // Per-group LIB
  const groups: ProjectGroup[] = ["T-1", "T-2", "Control"];
  const libChange = (g: ProjectGroup) => libPct(getGroupFarmers(mFarmers, g)) - libPct(getGroupFarmers(bFarmers, g));
  const groupRows = groups.map((g) => {
    const bg = getGroupFarmers(bFarmers, g);
    const mg = getGroupFarmers(mFarmers, g);
    return `| ${g} | ${formatPercent(libPct(bg))} | ${formatPercent(libPct(mg))} | ${pctPt(libPct(bg), libPct(mg))} | ${fmtB(medianIncome(bg))} | ${fmtM(medianIncome(mg))} |`;
  }).join("\n");
  const ctrlChange = libChange("Control");

  return `**Baseline → Midline Summary**

Group figures from the two survey rounds, all surveyed households in each round (${formatNumber(bFarmers.length)} in 2024, ${formatNumber(mFarmers.length)} in 2026, of which ${formatNumber(panelN)} appear in both):

| Metric | Baseline | Midline | Change |
|--------|----------|---------|--------|
| % Above LIB | ${formatPercent(bLIB)} | ${formatPercent(mLIB)} | ${pctPt(bLIB, mLIB)} |
| Median Income | ${fmtB(bMed)} | ${fmtM(mMed)} | ${pctChgMoney(bMed, mMed)} (${moneyBasis()}) |
| Women's empowerment score (0-8) | ${bWEI.toFixed(2)} | ${mWEI.toFixed(2)} | n/c, separate series |
| GAP adoption (40%+ band) | ${formatPercent(bAdopt)} | ${formatPercent(mAdopt)} | n/c, practice list changed |

**By Treatment Group:**

| Group | LIB (B) | LIB (M) | Δ | Income (B) | Income (M) |
|-------|---------|---------|---|------------|------------|
${groupRows}

T-1's share above LIB moved ${sign(libChange("T-1"))}${libChange("T-1").toFixed(1)}pp and T-2's ${sign(libChange("T-2"))}${libChange("T-2").toFixed(1)}pp between the two samples, against ${sign(ctrlChange)}${ctrlChange.toFixed(1)}pp for Control. The samples differ in composition and group assignment was not random; the midline report's matched comparison, not these figures, estimates the programme effect.` + methodologyBlock("lib", "wei", "gap", "income");
}

function generateLIBImpact(bFarmers: Farmer[], mFarmers: Farmer[]): string {
  const groups: ProjectGroup[] = ["T-1", "T-2", "Control"];

  // LIB transitions
  const bMap = new Map(bFarmers.map((f) => [f.id, f]));
  let belowToAbove = 0, aboveToBelow = 0, stayedAbove = 0, stayedBelow = 0;
  for (const mf of mFarmers) {
    const bf = bMap.get(mf.id);
    if (!bf) continue;
    const bAbove = isAboveLIB(bf.aboveLIB);
    const mAbove = isAboveLIB(mf.aboveLIB);
    if (!bAbove && mAbove) belowToAbove++;
    else if (bAbove && !mAbove) aboveToBelow++;
    else if (bAbove && mAbove) stayedAbove++;
    else stayedBelow++;
  }
  const totalMatched = belowToAbove + aboveToBelow + stayedAbove + stayedBelow;

  const groupRows = groups.map((g) => {
    const bg = getGroupFarmers(bFarmers, g);
    const mg = getGroupFarmers(mFarmers, g);
    const bL = libPct(bg);
    const mL = libPct(mg);
    const bFem = femaleLIBPct(bg);
    const mFem = femaleLIBPct(mg);
    return `| ${g} | ${formatPercent(bL)} | ${formatPercent(mL)} | ${pctPt(bL, mL)} | ${formatPercent(bFem)} → ${formatPercent(mFem)} |`;
  }).join("\n");

  return `**Living Income Benchmark (LIB) between rounds**

Share of households at or above the benchmark, each round against its own benchmark for the household's size:

**All surveyed households:** ${formatPercent(libPct(bFarmers))} (2024, n=${formatNumber(bFarmers.length)}) → ${formatPercent(libPct(mFarmers))} (2026, n=${formatNumber(mFarmers.length)}), ${pctPt(libPct(bFarmers), libPct(mFarmers))} between two samples of different composition

**Same households in both rounds** (n=${formatNumber(totalMatched)}):
- **${formatNumber(belowToAbove)}** crossed above the benchmark (${totalMatched ? ((belowToAbove / totalMatched) * 100).toFixed(1) : 0}%)
- **${formatNumber(aboveToBelow)}** fell below it (${totalMatched ? ((aboveToBelow / totalMatched) * 100).toFixed(1) : 0}%)
- **${formatNumber(stayedAbove)}** were above in both rounds
- **${formatNumber(stayedBelow)}** were below in both rounds

**By Group (all surveyed households, including Female LIB):**

| Group | LIB (B) | LIB (M) | Δ | Female LIB |
|-------|---------|---------|---|------------|
${groupRows}

Net, ${formatNumber(Math.abs(belowToAbove - aboveToBelow))} ${belowToAbove >= aboveToBelow ? "more households crossed above than fell below" : "more households fell below than crossed above"} among those interviewed in both rounds. These counts describe the same households; the midline report's matched comparison, not this figure, estimates the programme effect.` + methodologyBlock("lib", "income");
}

function generateTreatmentEffect(bFarmers: Farmer[], mFarmers: Farmer[]): string {
  // Simple DiD for key metrics
  const metrics: { label: string; extract: (f: Farmer[]) => number; format: "pct" | "usd" | "num" }[] = [
    { label: "% Above LIB", extract: (f) => libPct(f), format: "pct" },
    { label: "Median Income", extract: (f) => medianIncome(f), format: "usd" },
  ];

  const groups: ProjectGroup[] = ["T-1", "T-2"];
  const bCtrl = getGroupFarmers(bFarmers, "Control");
  const mCtrl = getGroupFarmers(mFarmers, "Control");

  const rows = metrics.flatMap((m) => {
    const change = (b: Farmer[], mm: Farmer[]) =>
      m.format === "usd" ? moneyDiff(m.extract(b), m.extract(mm)) : m.extract(mm) - m.extract(b);
    const ctrlChange = change(bCtrl, mCtrl);
    return groups.map((g) => {
      const bg = getGroupFarmers(bFarmers, g);
      const mg = getGroupFarmers(mFarmers, g);
      const trtChange = change(bg, mg);
      const did = trtChange - ctrlChange;
      const fmt = m.format === "usd" ? (v: number) => `${v > 0 ? "+" : ""}${formatDisplayMoney(v)}` : m.format === "pct" ? (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(1)}pp` : (v: number) => `${v > 0 ? "+" : ""}${v.toFixed(2)}`;
      return `| ${m.label} | ${g} | ${fmt(trtChange)} | ${fmt(ctrlChange)} | **${fmt(did)}** |`;
    });
  }).join("\n");

  return `**Unadjusted Difference in Differences (Baseline → Midline)**

Each row subtracts the Control group's change in the group mean from the treatment group's change:

**Unadjusted DiD = (Treatment_midline − Treatment_baseline) − (Control_midline − Control_baseline)**

| Metric | Group | Trt Change | Ctrl Change | **Unadjusted DiD** |
|--------|-------|------------|-------------|--------------------|
${rows}

**How to read it:**
- The figures describe how group averages moved between two survey samples of different composition (the 2024 and 2026 rounds share only part of their households)
- Group assignment was not random, so differences between groups can reflect who was enrolled as much as what the programme did
- The women's empowerment score (a separate series in 2026) and GAP adoption (practice list changed) are not differenced across rounds
- The midline report's matched comparison, not this table, estimates the programme effect` + methodologyBlock("did", "lib", "income");
}

function generateIncomeAnalysis(bFarmers: Farmer[], mFarmers: Farmer[]): string {
  const groups: ProjectGroup[] = ["T-1", "T-2", "Control"];

  const groupRows = groups.map((g) => {
    const bg = getGroupFarmers(bFarmers, g);
    const mg = getGroupFarmers(mFarmers, g);
    const bMed = medianIncome(bg);
    const mMed = medianIncome(mg);
    const bAvg = avgIncome(bg);
    const mAvg = avgIncome(mg);
    return `| ${g} | ${fmtB(bMed)} | ${fmtM(mMed)} | ${pctChgMoney(bMed, mMed)} | ${fmtB(bAvg)} | ${fmtM(mAvg)} |`;
  }).join("\n");

  // Income sources
  const bCropInc = avg(bFarmers.map((f) => (f.mintNetIncome ?? 0) + (f.riceNetIncome ?? 0) + (f.potatoNetIncome ?? 0) + (f.wheatNetIncome ?? 0) + (f.mustardNetIncome ?? 0)));
  const mCropInc = avg(mFarmers.map((f) => (f.mintNetIncome ?? 0) + (f.riceNetIncome ?? 0) + (f.potatoNetIncome ?? 0) + (f.wheatNetIncome ?? 0) + (f.mustardNetIncome ?? 0)));
  const bOff = avg(bFarmers.map((f) => f.offFarmNetIncome).filter((v): v is number => v != null && isFinite(v)));
  const mOff = avg(mFarmers.map((f) => f.offFarmNetIncome).filter((v): v is number => v != null && isFinite(v)));
  const bLive = avg(bFarmers.map((f) => (f.livestockIncome ?? 0) - (f.livestockExpenses ?? 0)));
  const mLive = avg(mFarmers.map((f) => (f.livestockIncome ?? 0) - (f.livestockExpenses ?? 0)));

  return `**Income Analysis — Baseline → Midline**

**By Treatment Group:**

| Group | Median (B) | Median (M) | Δ% | Mean (B) | Mean (M) |
|-------|-----------|-----------|-----|----------|----------|
${groupRows}

**Income Composition (Overall):**

| Source | Baseline | Midline | Change |
|--------|----------|---------|--------|
| Crop Income | ${fmtB(bCropInc)} | ${fmtM(mCropInc)} | ${pctChgMoney(bCropInc, mCropInc)} |
| Off-Farm Income | ${fmtB(bOff)} | ${fmtM(mOff)} | ${pctChgMoney(bOff, mOff)} |
| Livestock Net | ${fmtB(bLive)} | ${fmtM(mLive)} | ${pctChgMoney(bLive, mLive)} |

The tables compare group means and medians across two survey samples of different composition. The midline report's matched comparison, not these differences, estimates the programme effect on income.` + methodologyBlock("income", "lib");
}

function generateWomenImpact(bFarmers: Farmer[], mFarmers: Farmer[]): string {
  const groups: ProjectGroup[] = ["T-1", "T-2", "Control"];

  const groupRows = groups.map((g) => {
    const bg = getGroupFarmers(bFarmers, g);
    const mg = getGroupFarmers(mFarmers, g);
    const bW = weiScore(bg);
    const mW = weiScore(mg);
    const bFem = femaleLIBPct(bg);
    const mFem = femaleLIBPct(mg);
    return `| ${g} | ${bW.toFixed(2)} | ${mW.toFixed(2)} | ${formatPercent(bFem)} | ${formatPercent(mFem)} |`;
  }).join("\n");

  // Gender income gap
  const bMales = bFarmers.filter((f) => f.gender === "Male");
  const bFemales = bFarmers.filter((f) => f.gender === "Female");
  const mMales = mFarmers.filter((f) => f.gender === "Male");
  const mFemales = mFarmers.filter((f) => f.gender === "Female");
  const bMaleInc = avgIncome(bMales);
  const bFemaleInc = avgIncome(bFemales);
  const mMaleInc = avgIncome(mMales);
  const mFemaleInc = avgIncome(mFemales);
  const bGap = bMaleInc > 0 ? ((bMaleInc - bFemaleInc) / bMaleInc) * 100 : 0;
  const mGap = mMaleInc > 0 ? ((mMaleInc - mFemaleInc) / mMaleInc) * 100 : 0;

  const bFemLIB = femaleLIBPct(bFarmers);
  const mFemLIB = femaleLIBPct(mFarmers);

  return `**Women's empowerment and gender between rounds**

**Empowerment score (0-8) and female LIB by group** (2024 and 2026 scores are separate series, so no change column):

| Group | Score 2024 | Score 2026 | Fem LIB (B) | Fem LIB (M) |
|-------|------------|------------|-------------|-------------|
${groupRows}

**Gender income gap (mean net income):**
- Baseline: ${bGap.toFixed(1)}% (male respondents ${fmtB(bMaleInc)}, female ${fmtB(bFemaleInc)}; ${formatNumber(bFemales.length)} female records)
- Midline: ${mGap.toFixed(1)}% (male respondents ${fmtM(mMaleInc)}, female ${fmtM(mFemaleInc)}; ${formatNumber(mFemales.length)} female records)
- The gap is ${Math.abs(mGap - bGap).toFixed(1)}pp ${mGap < bGap ? "narrower" : "wider"} at midline

Female LIB attainment was ${formatPercent(bFemLIB)} in 2024 and ${formatPercent(mFemLIB)} in 2026 against ${formatPercent(libPct(bFarmers))} and ${formatPercent(libPct(mFarmers))} for all respondents. The female samples are small and the two rounds differ in composition; the midline report's matched comparison, not these figures, estimates the programme effect.` + methodologyBlock("wei", "lib");
}

function generateCropPerformance(bFarmers: Farmer[], mFarmers: Farmer[]): string {
  const crops = ["mint", "rice", "potato", "wheat", "mustard"];
  const cropNames: Record<string, string> = { mint: "Mint", rice: "Rice", potato: "Potato", wheat: "Wheat", mustard: "Mustard" };

  const rows = crops.map((crop) => {
    const key = `${crop}NetIncome` as keyof Farmer;
    const bVals = bFarmers.map((f) => f[key] as number).filter((v) => v != null && isFinite(v) && v !== 0);
    const mVals = mFarmers.map((f) => f[key] as number).filter((v) => v != null && isFinite(v) && v !== 0);
    const bAvg = avg(bVals);
    const mAvg = avg(mVals);
    return { crop: cropNames[crop], bAvg, mAvg, bN: bVals.length, mN: mVals.length, change: pctChgMoney(bAvg, mAvg) };
  }).filter((r) => r.bN > 0 || r.mN > 0);

  const tableRows = rows.map((r) => `| ${r.crop} | ${fmtB(r.bAvg)} | ${fmtM(r.mAvg)} | ${r.change} | ${r.bN} → ${r.mN} |`).join("\n");

  const bestCrop = rows.reduce((best: { crop: string; bAvg: number; mAvg: number; bN: number; mN: number; change: string; chg: number }, r) => {
    const chg = r.bAvg > 0 ? moneyPctChange(r.bAvg, r.mAvg) : 0;
    return chg > best.chg ? { ...r, chg } : best;
  }, { crop: "", bAvg: 0, mAvg: 0, bN: 0, mN: 0, change: "", chg: -Infinity });

  return `**Crop Performance — Baseline → Midline**

| Crop | Avg Income (B) | Avg Income (M) | Change | Growers |
|------|----------------|----------------|--------|---------|
${tableRows}

**Largest change:** ${bestCrop.crop}, at ${bestCrop.change} in mean net income per grower (${moneyBasis()}). Grower counts differ between rounds, so each column describes that round's growers.

Mint is the programme's focus crop; the Crops tab has yield, acreage and expense detail per crop.` + methodologyBlock("income");
}

function generateSustainability(bFarmers: Farmer[], mFarmers: Farmer[]): string {
  const sources: { key: keyof Farmer; label: string; better: "lower" | "higher" }[] = [
    { key: "soilCarbon", label: "Soil Carbon", better: "lower" },
    { key: "pesticide", label: "Pesticide", better: "lower" },
    { key: "electricity", label: "Electricity", better: "lower" },
    { key: "transportation", label: "Transport", better: "lower" },
    { key: "carbonFromTrees", label: "Tree Offset", better: "higher" },
    { key: "carbonFromHousehold", label: "Household", better: "lower" },
  ];

  const rows = sources.map((s) => {
    const bVal = avg(bFarmers.map((f) => f[s.key] as number).filter((v) => v != null && isFinite(v)));
    const mVal = avg(mFarmers.map((f) => f[s.key] as number).filter((v) => v != null && isFinite(v)));
    const dir = s.better === "lower" ? (mVal < bVal ? "✓" : "↑") : (mVal > bVal ? "✓" : "↓");
    return `| ${s.label} | ${formatNumber(bVal, 2)} | ${formatNumber(mVal, 2)} | ${pctChg(bVal, mVal)} | ${dir} |`;
  }).join("\n");

  // Net carbon
  const emKeys: (keyof Farmer)[] = ["soilCarbon", "pesticide", "electricity", "transportation", "miscActivities", "carbonFromHousehold"];
  const offKeys: (keyof Farmer)[] = ["carbonFromTrees"];
  const bNet = emKeys.reduce((s, k) => s + avg(bFarmers.map((f) => f[k] as number).filter((v) => v != null && isFinite(v))), 0) - offKeys.reduce((s, k) => s + avg(bFarmers.map((f) => f[k] as number).filter((v) => v != null && isFinite(v))), 0);
  const mNet = emKeys.reduce((s, k) => s + avg(mFarmers.map((f) => f[k] as number).filter((v) => v != null && isFinite(v))), 0) - offKeys.reduce((s, k) => s + avg(mFarmers.map((f) => f[k] as number).filter((v) => v != null && isFinite(v))), 0);

  return `**Sustainability & Carbon Footprint**

**Net Carbon:** ${formatNumber(bNet, 1)} kg → ${formatNumber(mNet, 1)} kg (${pctChg(bNet, mNet)})

| Source | Baseline | Midline | Change | Direction |
|--------|----------|---------|--------|-----------|
${rows}

Mean net carbon per farmer is ${mNet < bNet ? "lower" : "higher"} at midline than at baseline (${pctChg(bNet, mNet)}), on two samples of different composition.

---
*📐 Methodology: Carbon values in kg CO₂-equivalent per farmer per year. Net carbon = total emissions (soil, pesticide, electricity, transport, household, misc) minus tree offsets. ✓ marks a source that moved in the lower-emission direction (higher for tree offsets).*`;
}

function generateGaps(bFarmers: Farmer[], mFarmers: Farmer[]): string {
  const findings: string[] = [];

  const bLIB = libPct(bFarmers);
  const mLIB = libPct(mFarmers);
  findings.push(`**${formatPercent(mLIB)}** of midline households are at or above the Living Income Benchmark and ${formatPercent(100 - mLIB)} below it (${formatPercent(bLIB)} above in 2024, a different sample)`);

  const mFemLIB = femaleLIBPct(mFarmers);
  if (Math.abs(mFemLIB - mLIB) > 1) findings.push(`Among records with a female respondent, **${formatPercent(mFemLIB)}** are above the benchmark at midline, ${Math.abs(mFemLIB - mLIB).toFixed(1)}pp ${mFemLIB < mLIB ? "below" : "above"} the share for all respondents`);

  const t1LIBChange = libPct(getGroupFarmers(mFarmers, "T-1")) - libPct(getGroupFarmers(bFarmers, "T-1"));
  const t2LIBChange = libPct(getGroupFarmers(mFarmers, "T-2")) - libPct(getGroupFarmers(bFarmers, "T-2"));
  findings.push(`T-1's share above LIB moved **${sign(t1LIBChange)}${t1LIBChange.toFixed(1)}pp** and T-2's **${sign(t2LIBChange)}${t2LIBChange.toFixed(1)}pp** between the two samples; the midline report's matched estimates say whether either movement reflects the programme`);

  const mAdopt = gapAdoptPct(mFarmers);
  findings.push(`**${formatPercent(mAdopt)}** of midline farmers report the 40%+ GAP adoption band on the 2026 list of 17 mint practices; ${formatPercent(100 - mAdopt)} report less, and the 2024 figure is on a different practice list`);

  return `**Where the gaps are at midline**

${findings.map((f, i) => `${i + 1}. ${f}`).join("\n\n")}

**Reading these figures:**
- They are unadjusted differences between two survey samples of different composition
- Attribution of change to the programme comes from the midline report's matched estimates, not from these differences
- Gender differences in LIB attainment are visible in both rounds; the empowerment score is a separate series in 2026

**What comes next:** the endline round adds a third observation for the matched households, which lets the matched estimates be updated.` + methodologyBlock("lib", "wei", "gap", "did");
}

function generateGeneral(q: string, bFarmers: Farmer[], mFarmers: Farmer[]): string {
  // Fall back to a general overview with the key stats
  const bLIB = libPct(bFarmers);
  const mLIB = libPct(mFarmers);
  const bMed = medianIncome(bFarmers);
  const mMed = medianIncome(mFarmers);

  return `I can describe how the **2024 baseline and 2026 midline** rounds compare for the Shubh Samriddhi programme. Top-level figures, all surveyed households in each round:

- **LIB Attainment:** ${formatPercent(bLIB)} → ${formatPercent(mLIB)} (${pctPt(bLIB, mLIB)})
- **Median Income:** ${fmtB(bMed)} → ${fmtM(mMed)} (${pctChgMoney(bMed, mMed)})
- **Sample:** ${formatNumber(bFarmers.length)} baseline, ${formatNumber(mFarmers.length)} midline farmers

Try asking me about:
- **"What is the difference in differences?"** — unadjusted DiD table with its caveats
- **"How is LIB progressing?"** — Living income deep dive
- **"How has women's empowerment changed?"** — Empowerment score and female LIB by round
- **"Which crops are performing best?"** — Crop-level comparison
- **"Where are the gaps at midline?"** — Shares below the benchmark and the arms' movements, with their caveats`;
}

/* ── context-biased classification fallback ── */

const SECTION_TO_CATEGORY: Record<string, QuestionCategory> = {
  income: "income-analysis",
  crops: "crop-performance",
  women: "women-impact",
  sustainability: "sustainability",
  overview: "overview-progress",
};

function classifyWithContext(question: string, context?: ChatContext): { category: QuestionCategory; usedFallback: boolean } {
  const category = classifyQuestion(question);
  if (category !== "general" || !context?.section) {
    return { category, usedFallback: false };
  }
  const fallback = SECTION_TO_CATEGORY[context.section] ?? "overview-progress";
  return { category: fallback, usedFallback: true };
}

/* ── main entry point ── */

export function generateComparativeChatResponse(
  question: string,
  baselineFarmers: Farmer[],
  midlineFarmers: Farmer[],
  _previousMessages?: ChatMessage[],
  context?: ChatContext
): string {
  const { category, usedFallback } = classifyWithContext(question, context);

  const sectionLabels: Record<string, string> = {
    income: "Income", crops: "Crops", women: "Women's Empowerment",
    sustainability: "Sustainability", overview: "Overview",
  };
  const contextPrefix = usedFallback && context?.section
    ? `*Focusing on the **${sectionLabels[context.section] ?? context.section}** section you're viewing:*\n\n`
    : "";

  let response: string;
  switch (category) {
    case "overview-progress": response = generateOverviewProgress(baselineFarmers, midlineFarmers); break;
    case "lib-impact": response = generateLIBImpact(baselineFarmers, midlineFarmers); break;
    case "treatment-effect": response = generateTreatmentEffect(baselineFarmers, midlineFarmers); break;
    case "income-analysis": response = generateIncomeAnalysis(baselineFarmers, midlineFarmers); break;
    case "women-impact": response = generateWomenImpact(baselineFarmers, midlineFarmers); break;
    case "crop-performance": response = generateCropPerformance(baselineFarmers, midlineFarmers); break;
    case "sustainability": response = generateSustainability(baselineFarmers, midlineFarmers); break;
    case "recommendations": response = generateGaps(baselineFarmers, midlineFarmers); break;
    case "general":
    default:
      response = generateGeneral(question, baselineFarmers, midlineFarmers);
  }

  return contextPrefix + response;
}

/* ── Comparative Insights — structured insight objects for the analytics page ── */

export type InsightDirection = "positive" | "negative" | "neutral";

export interface ComparativeInsight {
  id: string;
  title: string;
  category: string;
  categoryIcon: string; // lucide icon name
  description: string;
  baselineValue: string;
  midlineValue: string;
  /** Column headings when the two values are not a baseline and a midline reading */
  valueLabels?: [string, string];
  change: string;
  direction: InsightDirection;
  sampleSize: number;
  detail?: string;
}

export interface PanelPair {
  baseline: Farmer;
  midline: Farmer;
}

/** Households interviewed in both rounds; they keep the same id across rounds. */
export function matchPanel(bFarmers: Farmer[], mFarmers: Farmer[]): PanelPair[] {
  const bMap = new Map(bFarmers.map((f) => [f.id, f]));
  const pairs: PanelPair[] = [];
  for (const mf of mFarmers) {
    const bf = bMap.get(mf.id);
    if (bf) pairs.push({ baseline: bf, midline: mf });
  }
  return pairs;
}

function dirFromChange(change: number): InsightDirection {
  if (change > 0.5) return "positive";
  if (change < -0.5) return "negative";
  return "neutral";
}

function signedPp(v: number): string {
  return `${sign(v)}${v.toFixed(1)}pp`;
}

export function generateComparativeInsights(
  bFarmers: Farmer[],
  mFarmers: Farmer[]
): ComparativeInsight[] {
  const insights: ComparativeInsight[] = [];
  const pairs = matchPanel(bFarmers, mFarmers);
  const n = pairs.length;
  if (!n) return insights;
  const panelB = pairs.map((p) => p.baseline);
  const panelM = pairs.map((p) => p.midline);
  const panelLabel = `${formatNumber(n)} panel households`;

  // 1. Median net income on the same households
  const bMed = medianIncome(panelB);
  const mMed = medianIncome(panelM);
  const incChange = bMed > 0 ? moneyPctChange(bMed, mMed) : 0;
  insights.push({
    id: "income-median",
    title: "Median net income, same households",
    category: "Income",
    categoryIcon: "DollarSign",
    description: `Median net income of the ${panelLabel} was ${fmtB(bMed)} in 2024 and ${fmtM(mMed)} in 2026, ${sign(incChange)}${incChange.toFixed(1)}% ${moneyBasis()}. The 2026 income measure is broader (value of all output, itemised costs, PDS rations), so part of the difference is definitional.`,
    baselineValue: fmtB(bMed),
    midlineValue: fmtM(mMed),
    change: `${sign(incChange)}${incChange.toFixed(1)}%`,
    direction: dirFromChange(incChange),
    sampleSize: n,
    detail: panelLabel,
  });

  // 2. Direction of income change on the same households
  const withIncome = pairs.filter((p) => p.baseline.totalNetIncomeUsd != null && p.midline.totalNetIncomeUsd != null);
  let higher = 0, lower = 0, muchLower = 0;
  for (const p of withIncome) {
    const b = toDisplayMoney(p.baseline.totalNetIncomeUsd!, "baseline");
    const m = toDisplayMoney(p.midline.totalNetIncomeUsd!, "midline");
    if (m > b) higher++;
    else if (m < b) lower++;
    if (m < b * 0.85) muchLower++;
  }
  const nInc = withIncome.length;
  const higherPct = nInc ? (higher / nInc) * 100 : 0;
  const lowerPct = nInc ? (lower / nInc) * 100 : 0;
  const muchLowerPct = nInc ? (muchLower / nInc) * 100 : 0;
  insights.push({
    id: "income-direction",
    title: "Direction of income change, same households",
    category: "Income",
    categoryIcon: "TrendingUp",
    description: `${formatPercent(higherPct)} of the ${formatNumber(nInc)} panel households with an income figure in both rounds reported higher net income in 2026 than in 2024 and ${formatPercent(lowerPct)} lower, ${moneyBasis()}; ${formatPercent(muchLowerPct)} (${formatNumber(muchLower)} households) were more than 15% lower. The Midline tab's "Panel: change since 2024" section reads the same households from the final file.`,
    baselineValue: `${formatPercent(higherPct)} (${formatNumber(higher)})`,
    midlineValue: `${formatPercent(lowerPct)} (${formatNumber(lower)})`,
    valueLabels: ["Higher than 2024", "Lower than 2024"],
    change: `${formatPercent(muchLowerPct)} >15% lower`,
    direction: "neutral",
    sampleSize: nInc,
    detail: panelLabel,
  });

  // 3. Above the benchmark on the same households
  const bLIB = libPct(panelB);
  const mLIB = libPct(panelM);
  let belowToAbove = 0, aboveToBelow = 0;
  for (const p of pairs) {
    const bAbove = isAboveLIB(p.baseline.aboveLIB);
    const mAbove = isAboveLIB(p.midline.aboveLIB);
    if (!bAbove && mAbove) belowToAbove++;
    else if (bAbove && !mAbove) aboveToBelow++;
  }
  insights.push({
    id: "lib-panel",
    title: "Above the Living Income Benchmark, same households",
    category: "Living Income",
    categoryIcon: "Target",
    description: `${formatPercent(bLIB)} of the ${panelLabel} were at or above the benchmark in 2024 and ${formatPercent(mLIB)} in 2026, each round against its own benchmark for the household's size: ${formatNumber(belowToAbove)} households crossed above and ${formatNumber(aboveToBelow)} fell below. All surveyed households, two different samples: ${formatPercent(libPct(bFarmers))} in 2024 (n=${formatNumber(bFarmers.length)}) and ${formatPercent(libPct(mFarmers))} in 2026 (n=${formatNumber(mFarmers.length)}).`,
    baselineValue: formatPercent(bLIB),
    midlineValue: formatPercent(mLIB),
    change: signedPp(mLIB - bLIB),
    direction: dirFromChange(mLIB - bLIB),
    sampleSize: n,
    detail: panelLabel,
  });

  // 4. Share above the benchmark relative to Control, same households
  const groupOf = (g: ProjectGroup) => pairs.filter((p) => p.midline.project === g);
  const groupChange = (g: ProjectGroup) => {
    const gp = groupOf(g);
    return libPct(gp.map((p) => p.midline)) - libPct(gp.map((p) => p.baseline));
  };
  const ctrlChange = groupChange("Control");
  const t1Change = groupChange("T-1");
  const t2Change = groupChange("T-2");
  const t1DiD = t1Change - ctrlChange;
  const t2DiD = t2Change - ctrlChange;
  insights.push({
    id: "lib-did",
    title: "Share above LIB relative to Control, same households",
    category: "Living Income",
    categoryIcon: "FlaskConical",
    description: `T-1's share above the benchmark moved ${signedPp(t1Change)} between 2024 and 2026 on the same households and T-2's ${signedPp(t2Change)}, against ${signedPp(ctrlChange)} for Control, which gives ${signedPp(t1DiD)} for T-1 and ${signedPp(t2DiD)} for T-2 relative to Control. These are unadjusted differences in differences on the panel; the midline report's matched comparison, not this figure, estimates the programme effect.`,
    baselineValue: signedPp(t1DiD),
    midlineValue: signedPp(t2DiD),
    valueLabels: ["T-1 vs Control", "T-2 vs Control"],
    change: `Control ${signedPp(ctrlChange)}`,
    direction: "neutral",
    sampleSize: n,
    detail: `T-1 ${formatNumber(groupOf("T-1").length)}, T-2 ${formatNumber(groupOf("T-2").length)}, Control ${formatNumber(groupOf("Control").length)}`,
  });

  // 5. Mint net income per grower, same households
  const mintPairs = pairs.filter((p) => p.baseline.mintNetIncome != null && p.baseline.mintNetIncome !== 0 && p.midline.mintNetIncome != null && p.midline.mintNetIncome !== 0);
  if (mintPairs.length >= 10) {
    const bMint = avg(mintPairs.map((p) => p.baseline.mintNetIncome!));
    const mMint = avg(mintPairs.map((p) => p.midline.mintNetIncome!));
    const mintChange = bMint > 0 ? moneyPctChange(bMint, mMint) : 0;
    insights.push({
      id: "mint-income",
      title: "Mint net income per grower, same households",
      category: "Crops",
      categoryIcon: "Wheat",
      description: `Among the ${formatNumber(mintPairs.length)} panel households with mint income in both rounds, mean mint net income was ${fmtB(bMint)} in 2024 and ${fmtM(mMint)} in 2026, ${sign(mintChange)}${mintChange.toFixed(1)}% ${moneyBasis()}. Mint is the programme's focus crop; the Crops tab has yield, acreage and expense detail.`,
      baselineValue: fmtB(bMint),
      midlineValue: fmtM(mMint),
      change: `${sign(mintChange)}${mintChange.toFixed(1)}%`,
      direction: dirFromChange(mintChange),
      sampleSize: mintPairs.length,
      detail: `${formatNumber(mintPairs.length)} mint growers in both rounds`,
    });
  }

  // 6. Women's empowerment score: separate series, no change computed
  const bWEI = weiScore(panelB);
  const mWEI = weiScore(panelM);
  const femaleM = panelM.filter((f) => f.gender === "Female");
  const femaleLibNote = femaleM.length >= 10
    ? ` Female LIB on the panel: ${formatPercent(femaleLIBPct(panelB.filter((f) => f.gender === "Female")))} in 2024 and ${formatPercent(femaleLIBPct(femaleM))} in 2026, on ${formatNumber(femaleM.length)} records with a female respondent in 2026.`
    : "";
  insights.push({
    id: "women-score",
    title: "Women's empowerment score",
    category: "Gender",
    categoryIcon: "Heart",
    description: `Mean score of the ${panelLabel} was ${bWEI.toFixed(2)} of 8 in 2024 and ${mWEI.toFixed(2)} of 8 in 2026. The score counts the eight household-influence items answered positively; N8, N9 and N14 were reworded in 2026, so the two rounds are separate series and the levels are not compared.${femaleLibNote}`,
    baselineValue: `${bWEI.toFixed(2)} / 8`,
    midlineValue: `${mWEI.toFixed(2)} / 8`,
    valueLabels: ["2024 series", "2026 series"],
    change: "n/c",
    direction: "neutral",
    sampleSize: n,
    detail: "Separate series",
  });

  // 7. Mint practice score: not comparable across rounds
  const bRate = mintPracticeRate(panelB);
  const mRate = mintPracticeRate(panelM);
  insights.push({
    id: "mint-practice-score",
    title: "Mint practice score",
    category: "Practices",
    categoryIcon: "Leaf",
    description: `Mean share of the listed practices adopted on mint was ${formatPercent(bRate)} in 2024 and ${formatPercent(mRate)} in 2026 on the ${panelLabel}. The codebook marks the two scores as not comparable: 2024 scored 31 generic practices and 2026 Tanager's 17 mint practices, so no change is computed.`,
    baselineValue: formatPercent(bRate),
    midlineValue: formatPercent(mRate),
    valueLabels: ["2024, 31 practices", "2026, 17 mint practices"],
    change: "n/c",
    direction: "neutral",
    sampleSize: n,
    detail: "Not comparable",
  });

  // 8. Training participation, same households
  const bTrain = trainingPct(panelB);
  const mTrain = trainingPct(panelM);
  insights.push({
    id: "training",
    title: "Training participation, same households",
    category: "Training",
    categoryIcon: "GraduationCap",
    description: `${formatPercent(bTrain)} of the ${panelLabel} reported agricultural training in 2024 (Shubh Mint/Tanager or another provider) and ${formatPercent(mTrain)} in 2026, when the provider was not asked.`,
    baselineValue: formatPercent(bTrain),
    midlineValue: formatPercent(mTrain),
    change: signedPp(mTrain - bTrain),
    direction: dirFromChange(mTrain - bTrain),
    sampleSize: n,
    detail: panelLabel,
  });

  // 9. FPC membership, same households
  const bFpc = fpcPct(panelB);
  const mFpc = fpcPct(panelM);
  const mMembers = panelM.filter((f) => isFpcMember(f.fpcMember));
  const mNonMembers = panelM.filter((f) => !isFpcMember(f.fpcMember));
  const memberNote = mMembers.length >= 10 && mNonMembers.length >= 10
    ? ` Median 2026 net income: members ${fmtM(medianIncome(mMembers))}, non-members ${fmtM(medianIncome(mNonMembers))}, an unadjusted difference between groups of different composition.`
    : "";
  insights.push({
    id: "fpc-membership",
    title: "FPC membership, same households",
    category: "Cooperatives",
    categoryIcon: "Users",
    description: `${formatPercent(bFpc)} of the ${panelLabel} were FPC members in 2024 and ${formatPercent(mFpc)} in 2026.${memberNote}`,
    baselineValue: formatPercent(bFpc),
    midlineValue: formatPercent(mFpc),
    change: signedPp(mFpc - bFpc),
    direction: dirFromChange(mFpc - bFpc),
    sampleSize: n,
    detail: `${formatNumber(mMembers.length)} members in 2026`,
  });

  return insights;
}
