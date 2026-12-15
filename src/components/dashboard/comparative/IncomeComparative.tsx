"use client";

import { useMemo } from "react";
import type { Farmer, ProjectGroup } from "@/lib/data/types";
import { useData } from "@/providers/DataProvider";
import { useGeo } from "@/providers/GeoProvider";
import { formatMoney, formatDisplayMoney, formatDisplayMoneyCompact, formatDisplayMoneyRange, formatLibBenchmark, toDisplayMoney, moneyDiff, moneyCode, formatPercent, formatNumber } from "@/lib/utils/formatters";
import { PROJECT_COLORS, CROP_COLORS, CROP_NAMES } from "@/lib/data/constants";
import { median, isAboveLIB } from "@/lib/utils/statistics";
import ChangeIndicator from "@/components/ui/ChangeIndicator";
import DumbbellChart from "@/components/charts/DumbbellChart";
import ChartContainer from "@/components/ui/ChartContainer";
import BarChartComponent from "@/components/charts/BarChartComponent";
import CropIncomeBarCard from "@/components/charts/CropIncomeBarCard";
import MethodNote from "@/components/ui/MethodNote";

interface IncomeComparativeProps {
  data: Farmer[];
  projectFilter?: string;
}

const ALL_GROUPS: ProjectGroup[] = ["T-1", "T-2", "Control"];
const TREATMENT_GROUPS: ProjectGroup[] = ["T-1", "T-2"];
const CROPS = ["mint", "rice", "potato", "wheat", "mustard"];

function avg(arr: number[]): number {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}
function med(arr: number[]): number {
  return arr.length ? median(arr) : 0;
}
function getIncome(farmers: Farmer[], key: keyof Farmer): number {
  const vals = farmers.map((f) => f[key] as number).filter((v): v is number => v != null && isFinite(v));
  return avg(vals);
}

export default function IncomeComparative({ data, projectFilter }: IncomeComparativeProps) {
  const { getRound } = useData();
  const { geoFilterRound } = useGeo();

  /* All farmers (geo+demo filtered) — for by-group comparison */
  const baselineFarmers = useMemo(
    () => geoFilterRound(getRound("baseline").farmers),
    [getRound, geoFilterRound]
  );
  const midlineFarmers = useMemo(
    () => geoFilterRound(getRound("midline").farmers),
    [getRound, geoFilterRound]
  );

  /* Project-filtered — for KPIs and overall metrics */
  const bFiltered = useMemo(
    () => projectFilter && projectFilter !== "all"
      ? baselineFarmers.filter((f) => f.project === projectFilter)
      : baselineFarmers,
    [baselineFarmers, projectFilter]
  );
  const mFiltered = useMemo(
    () => projectFilter && projectFilter !== "all"
      ? midlineFarmers.filter((f) => f.project === projectFilter)
      : midlineFarmers,
    [midlineFarmers, projectFilter]
  );

  // Comprehensive Income KPIs
  const incomeKPIs = useMemo(() => {
    const bInc = bFiltered.map((f) => f.totalNetIncomeUsd).filter((v): v is number => v != null && isFinite(v));
    const mInc = mFiltered.map((f) => f.totalNetIncomeUsd).filter((v): v is number => v != null && isFinite(v));
    const bOff = avg(bFiltered.map((f) => f.offFarmDependency).filter((v): v is number => v != null && isFinite(v)));
    const mOff = avg(mFiltered.map((f) => f.offFarmDependency).filter((v): v is number => v != null && isFinite(v)));
    const bLivestock = getIncome(bFiltered, "livestockIncome");
    const mLivestock = getIncome(mFiltered, "livestockIncome");
    const bOffFarm = getIncome(bFiltered, "offFarmIncome");
    const mOffFarm = getIncome(mFiltered, "offFarmIncome");
    const bFixed = getIncome(bFiltered, "fixedCostAllCrops");
    const mFixed = getIncome(mFiltered, "fixedCostAllCrops");
    const bLIB = bFiltered.length ? (bFiltered.filter((f) => isAboveLIB(f.aboveLIB)).length / bFiltered.length) * 100 : 0;
    const mLIB = mFiltered.length ? (mFiltered.filter((f) => isAboveLIB(f.aboveLIB)).length / mFiltered.length) * 100 : 0;

    return [
      { label: "Median Income", baseline: med(bInc), midline: med(mInc), format: "currency" as const, higherIsBetter: true },
      { label: "Mean Income", baseline: avg(bInc), midline: avg(mInc), format: "currency" as const, higherIsBetter: true },
      { label: "% Above LIB", baseline: bLIB, midline: mLIB, format: "percent" as const, higherIsBetter: true },
      { label: "Off-Farm Dependency", baseline: bOff, midline: mOff, format: "percent" as const, higherIsBetter: false },
      { label: "Avg Livestock Income", baseline: bLivestock, midline: mLivestock, format: "currency" as const, higherIsBetter: true },
      { label: "Avg Off-Farm Income", baseline: bOffFarm, midline: mOffFarm, format: "currency" as const, higherIsBetter: true },
      { label: "Avg Fixed Costs", baseline: bFixed, midline: mFixed, format: "currency" as const, higherIsBetter: false },
    ];
  }, [bFiltered, mFiltered]);

  /* Control = counterfactual — exclude from treatment-focused group comparisons */
  const visibleGroups = useMemo((): ProjectGroup[] => {
    if (!projectFilter || projectFilter === "all") return TREATMENT_GROUPS;
    return [projectFilter as ProjectGroup];
  }, [projectFilter]);

  // Income by group dumbbell
  const incomeDumbbell = useMemo(() => {
    return visibleGroups.map((g) => {
      const bGroup = baselineFarmers.filter((f) => f.project === g);
      const mGroup = midlineFarmers.filter((f) => f.project === g);
      const bInc = bGroup.map((f) => f.totalNetIncomeUsd).filter((v): v is number => v != null && isFinite(v));
      const mInc = mGroup.map((f) => f.totalNetIncomeUsd).filter((v): v is number => v != null && isFinite(v));
      return { label: g, baseline: toDisplayMoney(med(bInc), "baseline"), midline: toDisplayMoney(med(mInc), "midline"), color: PROJECT_COLORS[g] };
    });
  }, [baselineFarmers, midlineFarmers, visibleGroups]);

  // Income composition comparison (on-farm vs off-farm vs livestock) — project-filtered
  const compositionData = useMemo(() => {
    const calc = (farmers: Farmer[], round: string, roundId: "baseline" | "midline") => {
      const cropInc = avg(farmers.map((f) => {
        const crops = (f.mintNetIncome ?? 0) + (f.riceNetIncome ?? 0) + (f.potatoNetIncome ?? 0) + (f.wheatNetIncome ?? 0) + (f.mustardNetIncome ?? 0) + (f.otherCropsNetIncome ?? 0);
        return crops;
      }));
      const offFarm = getIncome(farmers, "offFarmNetIncome");
      const livestock = avg(farmers.map((f) => (f.livestockIncome ?? 0) - (f.livestockExpenses ?? 0)));
      const disp = (v: number) => +toDisplayMoney(v, roundId).toFixed(0);
      return { name: round, "Crop Income": disp(cropInc), "Off-Farm": disp(offFarm), "Livestock": disp(livestock) };
    };
    return [calc(bFiltered, "Baseline", "baseline"), calc(mFiltered, "Midline", "midline")];
  }, [bFiltered, mFiltered]);

  // Poverty progression by group. Tiers are cut in the display currency, each round converted at its own rate
  // (USD 500 / 1,500; INR 40k / 120k, close to the USD cuts at either round's rate).
  const tierCuts = moneyCode() === "INR" ? { low: 40_000, high: 120_000 } : { low: 500, high: 1_500 };
  const tierKeys = {
    extreme: `Extreme (<${formatDisplayMoneyCompact(tierCuts.low)})`,
    moderate: `Moderate (${formatDisplayMoneyCompact(tierCuts.low)}-${formatDisplayMoneyCompact(tierCuts.high)})`,
    above: `Upper tier (>${formatDisplayMoneyCompact(tierCuts.high)})`,
  };
  const povertyData = useMemo(() => {
    const result: Record<string, string | number>[] = [];
    for (const round of [{ farmers: baselineFarmers, label: "B", roundId: "baseline" }, { farmers: midlineFarmers, label: "M", roundId: "midline" }]) {
      for (const g of visibleGroups) {
        const gf = round.farmers.filter((f) => f.project === g);
        const gt = gf.length || 1;
        const incomes = gf.map((f) => toDisplayMoney(f.totalNetIncomeUsd ?? 0, round.roundId));
        const extreme = incomes.filter((inc) => inc < tierCuts.low).length;
        const moderate = incomes.filter((inc) => inc >= tierCuts.low && inc < tierCuts.high).length;
        const above = incomes.filter((inc) => inc >= tierCuts.high).length;
        result.push({
          name: `${g} (${round.label})`,
          [tierKeys.extreme]: +((extreme / gt) * 100).toFixed(1),
          [tierKeys.moderate]: +((moderate / gt) * 100).toFixed(1),
          [tierKeys.above]: +((above / gt) * 100).toFixed(1),
        });
      }
    }
    return result;
  }, [baselineFarmers, midlineFarmers, visibleGroups]);

  // Per-crop income changes — project-filtered
  const cropIncomeData = useMemo(() => {
    return CROPS.map((crop) => {
      const netKey = `${crop}NetIncome` as keyof Farmer;
      const bVals = bFiltered.map((f) => f[netKey] as number).filter((v) => v != null && isFinite(v) && v > 0);
      const mVals = mFiltered.map((f) => f[netKey] as number).filter((v) => v != null && isFinite(v) && v > 0);
      return {
        label: CROP_NAMES[crop] || crop,
        baseline: toDisplayMoney(avg(bVals), "baseline"),
        midline: toDisplayMoney(avg(mVals), "midline"),
        color: CROP_COLORS[crop] || "#007BFF",
        bGrowers: bVals.length,
        mGrowers: mVals.length,
      };
    }).filter((d) => d.baseline > 0 || d.midline > 0);
  }, [bFiltered, mFiltered]);

  // Off-farm & Livestock averages — for extras row
  const incomeExtras = useMemo(() => {
    const bOffFarm = avg(bFiltered.map((f) => f.offFarmNetIncome as number).filter((v) => v != null && isFinite(v)));
    const mOffFarm = avg(mFiltered.map((f) => f.offFarmNetIncome as number).filter((v) => v != null && isFinite(v)));
    const bLivestock = avg(bFiltered.map((f) => ((f.livestockIncome ?? 0) - (f.livestockExpenses ?? 0))).filter((v) => isFinite(v)));
    const mLivestock = avg(mFiltered.map((f) => ((f.livestockIncome ?? 0) - (f.livestockExpenses ?? 0))).filter((v) => isFinite(v)));
    return [
      { label: "Off-Farm", baseline: toDisplayMoney(bOffFarm, "baseline"), midline: toDisplayMoney(mOffFarm, "midline") },
      { label: "Livestock", baseline: toDisplayMoney(bLivestock, "baseline"), midline: toDisplayMoney(mLivestock, "midline") },
    ];
  }, [bFiltered, mFiltered]);

  // Income distribution shift — project-filtered. Bins are cut in the display currency, each round converted at its own rate.
  const distData = useMemo(() => {
    const edges = moneyCode() === "INR"
      ? [-Infinity, 0, 40_000, 80_000, 160_000, 240_000, 400_000, Infinity]
      : [-Infinity, 0, 500, 1000, 2000, 3000, 5000, Infinity];
    const bins = edges.slice(0, -1).map((min, i) => ({ min, max: edges[i + 1], range: formatDisplayMoneyRange(min, edges[i + 1]) }));
    const countBin = (farmers: Farmer[], roundId: string) => {
      const total = farmers.length || 1;
      return bins.map((b) => {
        const count = farmers.filter((f) => {
          const inc = toDisplayMoney(f.totalNetIncomeUsd ?? 0, roundId);
          return inc >= b.min && inc < b.max;
        }).length;
        return +((count / total) * 100).toFixed(1);
      });
    };
    const bCounts = countBin(bFiltered, "baseline");
    const mCounts = countBin(mFiltered, "midline");
    return bins.map((b, i) => ({
      name: b.range,
      Baseline: bCounts[i],
      Midline: mCounts[i],
    }));
  }, [bFiltered, mFiltered]);

  if (!baselineFarmers.length || !midlineFarmers.length) {
    return (
      <div className="text-center py-12 text-[var(--text-tertiary)] text-sm">
        Both baseline and midline data are required for income comparison.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* ── 1. Income KPIs ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {incomeKPIs.map((kpi) => (
          <div key={kpi.label} className="brand-card p-3 space-y-1.5">
            <div className="text-[10px] font-semibold text-[var(--text-tertiary)] uppercase tracking-wider">{kpi.label}</div>
            <div className="flex items-baseline gap-2">
              <span className="text-base font-bold font-mono text-[var(--text-primary)]">
                {kpi.format === "currency" ? formatMoney(kpi.midline, "midline") : formatPercent(kpi.midline)}
              </span>
              <ChangeIndicator value={kpi.format === "currency" ? moneyDiff(kpi.baseline, kpi.midline) : kpi.midline - kpi.baseline} format={kpi.format} higherIsBetter={kpi.higherIsBetter} />
            </div>
            <div className="text-[9px] text-[var(--text-tertiary)] font-mono">
              was {kpi.format === "currency" ? formatMoney(kpi.baseline, "baseline") : formatPercent(kpi.baseline)}
            </div>
          </div>
        ))}
      </div>

      {/* ── 2. Income by Group ── */}
      <ChartContainer title="Median Income by Group" subtitle="Baseline → Midline"
        tableData={incomeDumbbell.map((d) => ({
          Group: d.label,
          Baseline: formatDisplayMoney(d.baseline),
          Midline: formatDisplayMoney(d.midline),
          Change: formatDisplayMoney(d.midline - d.baseline),
        }))}
      >
        <DumbbellChart rows={incomeDumbbell} formatter={(v) => formatDisplayMoney(v)} height={160} />
        <MethodNote
          summary="Unadjusted group-level comparison of median total net household income, each round at its own market exchange rate. Median reduces sensitivity to outlier incomes."
          caveats={[
            "Groups are not randomly assigned — differences may reflect selection effects, not program impact alone. The midline report's matched estimates, not these differences, attribute change to the programme.",
          ]}
        />
      </ChartContainer>

      {/* ── 3. Poverty Progression — "Who's escaping poverty?" ── */}
      <ChartContainer title="Poverty Progression by Group" subtitle="% of farmers by income category (stacked)" tableData={povertyData}>
        <BarChartComponent
          data={povertyData}
          dataKey={tierKeys.above}
          nameKey="name"
          layout="vertical"
          series={[
            { key: tierKeys.extreme, label: tierKeys.extreme, color: "#910D63", stackId: "a" },
            { key: tierKeys.moderate, label: tierKeys.moderate, color: "#FFB703", stackId: "a" },
            { key: tierKeys.above, label: tierKeys.above, color: "#00A17D", stackId: "a" },
          ]}
          height={povertyData.length * 36 + 40}
          tooltipTitle="Income Category"
          tooltipUnit="%"
        />
        <MethodNote
          summary={`Poverty categories: Extreme (<${formatDisplayMoney(tierCuts.low)}/yr), Moderate (${formatDisplayMoney(tierCuts.low)}–${formatDisplayMoney(tierCuts.high)}/yr), Upper tier (>${formatDisplayMoney(tierCuts.high)}/yr). These are project-specific income tiers based on total net household income, each round converted at its own exchange rate.`}
          details={[
            "Categories are computed per group per round. Stacked bars sum to 100% for each group-round combination.",
            `The upper tier cut (${formatDisplayMoney(tierCuts.high)}) is not the living income benchmark (${formatLibBenchmark("baseline")}/yr in 2024, ${formatLibBenchmark("midline")}/yr in 2026, for six persons).`,
          ]}
        />
      </ChartContainer>

      {/* ── 4. Income Distribution Shift — "How did the curve move?" ── */}
      <ChartContainer title="Income Distribution Shift" subtitle="% of farmers in each income bracket" tableData={distData}>
        <BarChartComponent
          data={distData}
          dataKey="Midline"
          nameKey="name"
          series={[
            { key: "Baseline", label: "Baseline", color: "#6F42C1", opacity: 0.4 },
            { key: "Midline", label: "Midline", color: "#00A17D" },
          ]}
          height={200}
          tooltipTitle="% Farmers"
          tooltipUnit="%"
        />
        <MethodNote
          summary="Income bins show the percentage of farmers falling in each income bracket. Shift rightward (toward higher brackets) indicates overall income growth."
          caveats={[
            "Bin boundaries are fixed across rounds in the display currency, with each round converted at its own exchange rate — changes reflect actual income movement, not reclassification.",
            "Repeated cross-section: not all the same individuals appear in both rounds.",
          ]}
        />
      </ChartContainer>

      {/* ── 5. Income Composition — "Where does income come from?" ── */}
      <ChartContainer title="Income Composition" subtitle="Avg per farmer: crops vs off-farm vs livestock" tableData={compositionData}>
        <BarChartComponent
          data={compositionData}
          dataKey="Crop Income"
          nameKey="name"
          series={[
            { key: "Crop Income", label: "Crop Income", color: "#007BFF" },
            { key: "Off-Farm", label: "Off-Farm", color: "#FFB703" },
            { key: "Livestock", label: "Livestock", color: "#00A17D" },
          ]}
          height={150}
          tooltipTitle="Avg Income"
          tooltipFormatter={(v) => formatDisplayMoney(v)}
        />
        <MethodNote
          summary="Income decomposed into three sources: crop income (sum of net income from all cultivated crops), off-farm income, and livestock net income (income − expenses)."
          details={[
            "Crop income aggregates mint, rice, potato, wheat, mustard, and other crops. Off-farm includes wage labour, remittances, and non-agricultural enterprise.",
            "All values are average per farmer (each round at its own market exchange rate, annualised).",
          ]}
        />
      </ChartContainer>

      {/* ── 6. Per-Crop Income — "Which crops contribute?" ── */}
      <ChartContainer title="Income by Crop" subtitle="Avg net income per grower — Baseline vs Midline"
        tableData={cropIncomeData.map((d) => ({
          Crop: d.label,
          Baseline: formatDisplayMoney(d.baseline),
          Midline: formatDisplayMoney(d.midline),
          Change: formatDisplayMoney(d.midline - d.baseline),
          "Baseline Growers": d.bGrowers,
          "Midline Growers": d.mGrowers,
        }))}
      >
        <CropIncomeBarCard
          rows={cropIncomeData.map((d) => ({
            crop: d.label,
            color: d.color,
            baseline: d.baseline,
            midline: d.midline,
            bGrowers: d.bGrowers,
            mGrowers: d.mGrowers,
          }))}
          extras={incomeExtras}
          metric="avg"
        />
        <MethodNote
          summary="Per-crop net income = gross crop income − crop expenses. Only farmers with non-zero income for each crop are included."
          details={[
            "Money is USD at each round's market rate (0.012 in 2024, 0.01047 in 2026), shown in the display currency at the same rate. Income recall relies on farmer self-reporting.",
          ]}
          caveats={[
            "Pre-post comparison — does not control for weather, market prices, or other confounders between survey rounds.",
          ]}
        />
      </ChartContainer>
    </div>
  );
}
