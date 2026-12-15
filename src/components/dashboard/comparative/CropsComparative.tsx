"use client";

import { useMemo, useState, useEffect } from "react";
import type { Farmer, CropRecord, ProjectGroup } from "@/lib/data/types";
import { useData } from "@/providers/DataProvider";
import { useGeo } from "@/providers/GeoProvider";
import { formatMoney, formatDisplayMoney, toDisplayMoney, moneyDiff, moneyPctChange, formatNumber } from "@/lib/utils/formatters";
import { CROP_COLORS, CROP_NAMES, CROPS } from "@/lib/data/constants";
import { loadCropData } from "@/lib/data/loader";
import ChangeIndicator from "@/components/ui/ChangeIndicator";
import DumbbellChart from "@/components/charts/DumbbellChart";
import ChartContainer from "@/components/ui/ChartContainer";
import RadarChartComponent from "@/components/charts/RadarChartComponent";
import BarChartComponent from "@/components/charts/BarChartComponent";
import CropMetricMatrix from "@/components/charts/CropMetricMatrix";
import CropIncomeBarCard from "@/components/charts/CropIncomeBarCard";
import MethodNote from "@/components/ui/MethodNote";

interface CropsComparativeProps {
  data: Farmer[];
  projectFilter?: string;
}

const ALL_GROUPS: ProjectGroup[] = ["T-1", "T-2", "Control"];
const TREATMENT_GROUPS: ProjectGroup[] = ["T-1", "T-2"];
const GROUP_COLORS: Record<string, string> = {
  "T-1": "#007BFF",
  "T-2": "#6F42C1",
  Control: "#FFB703",
};
const YIELD_UNIT: Record<string, string> = {
  mint: "kg/acre",
  rice: "q/acre",
  potato: "q/acre",
  wheat: "q/acre",
  mustard: "q/acre",
};
const MINT_YIELD_CAVEAT = "Mint yield: 2024 litres of oil per acre, 2026 kilograms; about 0.90 kg per litre, unconfirmed, so read the gap not the level.";
const MONEY_BASIS = "Money is USD at each round's market rate (0.012 in 2024, 0.01047 in 2026), shown in the display currency at the same rate.";

/** Wheat area and yield were dropped from the 2026 instrument */
function noMidlineValue(crop: string): string {
  return crop === "wheat" ? "not asked in 2026" : "N/A";
}

/* ── helpers ── */
function safeMean(arr: number[]): number {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function safeMedian(arr: number[]): number {
  if (!arr.length) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function getCropNetIncome(farmers: Farmer[], crop: string): number[] {
  const key = `${crop}NetIncome` as keyof Farmer;
  return farmers
    .map((f) => f[key] as number)
    .filter((v) => v != null && isFinite(v) && v !== 0);
}

function getCropGrowers(farmers: Farmer[], crop: string): number {
  return getCropNetIncome(farmers, crop).length;
}

function getCropAvgIncome(farmers: Farmer[], crop: string): number {
  const vals = getCropNetIncome(farmers, crop);
  return safeMean(vals);
}

function getCropMedianIncome(farmers: Farmer[], crop: string): number {
  const vals = getCropNetIncome(farmers, crop);
  return safeMedian(vals);
}

function pctChange(b: number, m: number): number | undefined {
  if (!b || !isFinite(b)) return undefined;
  return ((m - b) / Math.abs(b)) * 100;
}

type Round = "baseline" | "midline";

/** A USD value of one round, shown in the display currency at that round's rate */
function fmt$(v: number, round: Round): string {
  return formatMoney(v, round);
}

/** Midline minus baseline, each converted at its own rate */
function fmtDiff$(b: number, m: number): string {
  return formatDisplayMoney(moneyDiff(b, m));
}

function fmtN(v: number, dec = 1): string {
  if (v == null || !isFinite(v)) return "N/A";
  return formatNumber(v, dec);
}

function fmtSafe$(v: number, round: Round): string {
  if (v == null || !isFinite(v)) return "N/A";
  return formatMoney(v, round);
}

/* ── per-crop record stats ── */
interface CropRoundStats {
  crop: string;
  growers: number;
  avgYield: number;
  avgAcre: number;
  avgIncome: number;
  avgExpenses: number;
  avgNetIncome: number;
  medianNetIncome: number;
  totalAcre: number;
  yieldN: number;
  acreN: number;
  expensesN: number;
  netN: number;
}

function computeCropRecordStats(
  records: CropRecord[],
  farmerIds: Set<number>
): CropRoundStats {
  // Only include records for geo-filtered farmers who actually grow this crop
  const filtered = records.filter((r) => {
    if (!farmerIds.has(r.id)) return false;
    const acre = typeof r.acre === "number" ? r.acre : parseFloat(r.acre as unknown as string);
    return (acre > 0) || (r.netIncome != null && r.netIncome !== 0) || (r.yield > 0);
  });

  if (!filtered.length) {
    return {
      crop: records[0]?.crop ?? "",
      growers: 0,
      avgYield: 0,
      avgAcre: 0,
      avgIncome: 0,
      avgExpenses: 0,
      avgNetIncome: 0,
      medianNetIncome: 0,
      totalAcre: 0,
      yieldN: 0,
      acreN: 0,
      expensesN: 0,
      netN: 0,
    };
  }

  const parseNum = (v: unknown): number | null => {
    const n = typeof v === "number" ? v : parseFloat(v as string);
    return n != null && isFinite(n) && n > 0 ? n : null;
  };

  const yields = filtered.map((r) => parseNum(r.yield)).filter((v): v is number => v !== null);
  const acres = filtered.map((r) => parseNum(r.acre)).filter((v): v is number => v !== null);
  const incomes = filtered.map((r) => r.income).filter((v) => v != null && isFinite(v));
  const expenses = filtered.map((r) => r.expenses).filter((v) => v != null && isFinite(v) && v > 0);
  const netIncomes = filtered.map((r) => r.netIncome).filter((v) => v != null && isFinite(v));

  const avgYield = safeMean(yields);
  const avgAcre = safeMean(acres);
  const totalAcre = acres.reduce((a, b) => a + b, 0);

  return {
    crop: records[0]?.crop ?? "",
    growers: filtered.length,
    avgYield,
    avgAcre,
    avgIncome: safeMean(incomes),
    avgExpenses: safeMean(expenses),
    avgNetIncome: safeMean(netIncomes),
    medianNetIncome: safeMedian(netIncomes),
    totalAcre,
    yieldN: yields.length,
    acreN: acres.length,
    expensesN: expenses.length,
    netN: netIncomes.length,
  };
}

export default function CropsComparative({ data, projectFilter }: CropsComparativeProps) {
  const { getRound } = useData();
  const { geoFilterRound } = useGeo();

  /* ── farmer data — all (for by-group comparisons) ── */
  const baselineFarmers = useMemo(
    () => geoFilterRound(getRound("baseline").farmers),
    [getRound, geoFilterRound]
  );
  const midlineFarmers = useMemo(
    () => geoFilterRound(getRound("midline").farmers),
    [getRound, geoFilterRound]
  );

  /* ── project-filtered — for KPIs and overall metrics ── */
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

  /* ── load crop records for both rounds ── */
  const [cropRecordsB, setCropRecordsB] = useState<Map<string, CropRecord[]>>(new Map());
  const [cropRecordsM, setCropRecordsM] = useState<Map<string, CropRecord[]>>(new Map());
  const [cropDataLoading, setCropDataLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setCropDataLoading(true);
    Promise.all([
      Promise.all(CROPS.map(async (c) => [c, await loadCropData(c, "baseline")] as [string, CropRecord[]])),
      Promise.all(CROPS.map(async (c) => [c, await loadCropData(c, "midline")] as [string, CropRecord[]])),
    ]).then(([bResults, mResults]) => {
      if (cancelled) return;
      const bMap = new Map<string, CropRecord[]>();
      const mMap = new Map<string, CropRecord[]>();
      for (const [crop, recs] of bResults) bMap.set(crop, recs);
      for (const [crop, recs] of mResults) mMap.set(crop, recs);
      setCropRecordsB(bMap);
      setCropRecordsM(mMap);
      setCropDataLoading(false);
    }).catch(() => {
      if (!cancelled) setCropDataLoading(false);
    });
    return () => { cancelled = true; };
  }, []);

  /* ── IDs for crop record filtering (project-filtered) ── */
  const bFarmerIds = useMemo(() => new Set(bFiltered.map((f) => f.id)), [bFiltered]);
  const mFarmerIds = useMemo(() => new Set(mFiltered.map((f) => f.id)), [mFiltered]);

  /* ── detailed crop stats from records ── */
  const detailedCropStats = useMemo(() => {
    if (cropRecordsB.size === 0 && cropRecordsM.size === 0) return [];
    return CROPS.map((crop) => {
      const bRecs = cropRecordsB.get(crop) || [];
      const mRecs = cropRecordsM.get(crop) || [];
      const bStats = computeCropRecordStats(bRecs, bFarmerIds);
      const mStats = computeCropRecordStats(mRecs, mFarmerIds);
      return {
        crop,
        name: CROP_NAMES[crop] || crop,
        color: CROP_COLORS[crop] || "#007BFF",
        baseline: bStats,
        midline: mStats,
      };
    }).filter((c) => c.baseline.growers > 0 || c.midline.growers > 0);
  }, [cropRecordsB, cropRecordsM, bFarmerIds, mFarmerIds]);

  /* ── farmer-level crop income KPIs — project-filtered ── */
  const cropKPIs = useMemo(() => {
    return CROPS.map((crop) => {
      const bIncome = getCropAvgIncome(bFiltered, crop);
      const mIncome = getCropAvgIncome(mFiltered, crop);
      const bMedian = getCropMedianIncome(bFiltered, crop);
      const mMedian = getCropMedianIncome(mFiltered, crop);
      const bGrowers = getCropGrowers(bFiltered, crop);
      const mGrowers = getCropGrowers(mFiltered, crop);
      return {
        crop,
        name: CROP_NAMES[crop] || crop,
        color: CROP_COLORS[crop] || "#007BFF",
        bIncome, mIncome,
        bMedian, mMedian,
        bGrowers, mGrowers,
      };
    }).filter((c) => c.bGrowers > 0 || c.mGrowers > 0);
  }, [bFiltered, mFiltered]);

  /* Control = counterfactual — exclude from treatment-focused group comparisons */
  const visibleGroups = useMemo((): ProjectGroup[] => {
    if (!projectFilter || projectFilter === "all") return TREATMENT_GROUPS;
    return [projectFilter as ProjectGroup];
  }, [projectFilter]);

  /* ── per-group per-crop income ── */
  const groupCropData = useMemo(() => {
    const results: Array<{
      crop: string;
      name: string;
      groups: Array<{ group: ProjectGroup; bIncome: number; mIncome: number; bGrowers: number; mGrowers: number }>;
    }> = [];
    for (const crop of CROPS) {
      const groups = visibleGroups.map((g) => {
        const bGroup = baselineFarmers.filter((f) => f.project === g);
        const mGroup = midlineFarmers.filter((f) => f.project === g);
        return {
          group: g,
          bIncome: getCropAvgIncome(bGroup, crop),
          mIncome: getCropAvgIncome(mGroup, crop),
          bGrowers: getCropGrowers(bGroup, crop),
          mGrowers: getCropGrowers(mGroup, crop),
        };
      });
      if (groups.some((g) => g.bGrowers > 0 || g.mGrowers > 0)) {
        results.push({ crop, name: CROP_NAMES[crop] || crop, groups });
      }
    }
    return results;
  }, [baselineFarmers, midlineFarmers, visibleGroups]);

  /* ── mint practice adoption — project-filtered ── */
  const mintAdoption = useMemo(() => {
    const bVals = bFiltered.map((f) => f.practiceAdoptRateMint).filter((v): v is number => v != null && isFinite(v));
    const mVals = mFiltered.map((f) => f.practiceAdoptRateMint).filter((v): v is number => v != null && isFinite(v));
    return {
      bRate: safeMean(bVals),
      mRate: safeMean(mVals),
      bCount: bVals.length,
      mCount: mVals.length,
    };
  }, [bFiltered, mFiltered]);

  /* ── income composition (crop share) — project-filtered ── */
  const incomeComposition = useMemo(() => {
    const computeShares = (farmers: Farmer[]) => {
      const cropTotals: Record<string, number> = {};
      let grandTotal = 0;
      for (const crop of CROPS) {
        const vals = getCropNetIncome(farmers, crop);
        const total = vals.reduce((a, b) => a + b, 0);
        cropTotals[crop] = Math.max(0, total);
        grandTotal += Math.max(0, total);
      }
      return CROPS.map((crop) => ({
        crop,
        name: CROP_NAMES[crop] || crop,
        color: CROP_COLORS[crop] || "#007BFF",
        share: grandTotal > 0 ? (cropTotals[crop] / grandTotal) * 100 : 0,
        total: cropTotals[crop],
      }));
    };
    return { baseline: computeShares(bFiltered), midline: computeShares(mFiltered) };
  }, [bFiltered, mFiltered]);

  /* ── dumbbell data for income ── */
  const incomeDumbbell = useMemo(
    () => cropKPIs.map((c) => ({ label: c.name, baseline: c.bIncome, midline: c.mIncome, color: c.color })),
    [cropKPIs]
  );

  /* ── acreage rows with an area value in both rounds ── */
  const acreageRows = useMemo(
    () => detailedCropStats.filter((c) => c.baseline.acreN > 0 && c.midline.acreN > 0),
    [detailedCropStats]
  );

  /* ── grower comparison data ── */
  const growerData = useMemo(
    () => cropKPIs.map((c) => ({ name: c.name, Baseline: c.bGrowers, Midline: c.mGrowers })),
    [cropKPIs]
  );

  /* ── radar data ── */
  const radarData = useMemo(
    () => cropKPIs.map((c) => ({ subject: c.name, Baseline: Math.round(c.bIncome), Midline: Math.round(c.mIncome) })),
    [cropKPIs]
  );

  if (!baselineFarmers.length || !midlineFarmers.length) {
    return (
      <div className="text-center py-12 text-[var(--text-tertiary)] text-sm">
        Both baseline and midline data are required for crop comparison.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* ── 1. Per-Crop KPI Cards (enhanced) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {cropKPIs.map((c) => {
          const detail = detailedCropStats.find((d) => d.crop === c.crop);
          return (
            <div
              key={c.crop}
              className="brand-card p-3 space-y-2"
              style={{ borderTop: `3px solid ${c.color}` }}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold text-[var(--text-tertiary)] uppercase tracking-wider">
                  {c.name}
                </span>
                <span className="text-[9px] font-mono text-[var(--text-tertiary)]">
                  {c.bGrowers} → {c.mGrowers} growers
                </span>
              </div>

              {/* Income row */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="text-[9px] text-[var(--text-tertiary)]">Avg Net Income</div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-sm font-bold font-mono text-[var(--text-primary)]">{fmt$(c.mIncome, "midline")}</span>
                    <ChangeIndicator value={moneyDiff(c.bIncome, c.mIncome)} format="currency" size="sm" />
                  </div>
                  <div className="text-[8px] text-[var(--text-tertiary)] font-mono">was {fmt$(c.bIncome, "baseline")}</div>
                </div>
                <div>
                  <div className="text-[9px] text-[var(--text-tertiary)]">Median Net Income</div>
                  <div className="flex items-baseline gap-1">
                    <span className="text-sm font-bold font-mono text-[var(--text-primary)]">{fmt$(c.mMedian, "midline")}</span>
                    <ChangeIndicator value={moneyDiff(c.bMedian, c.mMedian)} format="currency" size="sm" />
                  </div>
                  <div className="text-[8px] text-[var(--text-tertiary)] font-mono">was {fmt$(c.bMedian, "baseline")}</div>
                </div>
              </div>

              {/* Yield / Acreage / Expenses (from crop records) */}
              {detail && !cropDataLoading && (detail.baseline.growers > 0 || detail.midline.growers > 0) && (
                <div className="grid grid-cols-3 gap-1 pt-1 border-t border-[var(--border-primary)]">
                  <div>
                    <div className="text-[8px] text-[var(--text-tertiary)]">Yield/Acre</div>
                    {detail.midline.yieldN > 0 ? (
                      <>
                        <div className="text-[10px] font-mono font-semibold text-[var(--text-primary)]">
                          {fmtN(detail.midline.avgYield, 1)} {YIELD_UNIT[c.crop]}
                        </div>
                        {detail.baseline.yieldN > 0 && (
                          <ChangeIndicator
                            value={detail.midline.avgYield - detail.baseline.avgYield}
                            format="index"
                            size="sm"
                            percentChange={pctChange(detail.baseline.avgYield, detail.midline.avgYield)}
                          />
                        )}
                        <div className="text-[7px] text-[var(--text-tertiary)] font-mono">n={detail.midline.yieldN}</div>
                      </>
                    ) : (
                      <div className="text-[9px] italic text-[var(--text-tertiary)]">{noMidlineValue(c.crop)}</div>
                    )}
                  </div>
                  <div>
                    <div className="text-[8px] text-[var(--text-tertiary)]">Avg Acre</div>
                    {detail.midline.acreN > 0 ? (
                      <>
                        <div className="text-[10px] font-mono font-semibold text-[var(--text-primary)]">
                          {fmtN(detail.midline.avgAcre, 2)}
                        </div>
                        {detail.baseline.acreN > 0 && (
                          <ChangeIndicator
                            value={detail.midline.avgAcre - detail.baseline.avgAcre}
                            format="index"
                            size="sm"
                            percentChange={pctChange(detail.baseline.avgAcre, detail.midline.avgAcre)}
                          />
                        )}
                        <div className="text-[7px] text-[var(--text-tertiary)] font-mono">n={detail.midline.acreN}</div>
                      </>
                    ) : (
                      <div className="text-[9px] italic text-[var(--text-tertiary)]">{noMidlineValue(c.crop)}</div>
                    )}
                  </div>
                  <div>
                    <div className="text-[8px] text-[var(--text-tertiary)]">Avg Expenses</div>
                    <div className="text-[10px] font-mono font-semibold text-[var(--text-primary)]">
                      {fmt$(detail.midline.avgExpenses, "midline")}
                    </div>
                    {detail.baseline.avgExpenses > 0 && (
                      <ChangeIndicator
                        value={moneyDiff(detail.baseline.avgExpenses, detail.midline.avgExpenses)}
                        format="currency"
                        higherIsBetter={false}
                        size="sm"
                      />
                    )}
                    <div className="text-[7px] text-[var(--text-tertiary)] font-mono">n={detail.midline.expensesN}</div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* ── 2. Income by Crop ── */}
      <ChartContainer
        title="Income by Crop"
        subtitle="Avg net income per grower — Baseline vs Midline"
        tableData={cropKPIs.map((c) => ({
          Crop: c.name,
          Baseline: fmt$(c.bIncome, "baseline"),
          Midline: fmt$(c.mIncome, "midline"),
          Change: fmtDiff$(c.bIncome, c.mIncome),
          "Baseline Growers": c.bGrowers,
          "Midline Growers": c.mGrowers,
        }))}
      >
        <CropIncomeBarCard
          rows={cropKPIs.map((c) => ({
            crop: c.name,
            color: c.color,
            baseline: toDisplayMoney(c.bIncome, "baseline"),
            midline: toDisplayMoney(c.mIncome, "midline"),
            bGrowers: c.bGrowers,
            mGrowers: c.mGrowers,
          }))}
          metric="avg"
        />
        <MethodNote
          summary={`Per-crop net income = gross crop income − crop expenses. Mean of all farmers who grew that crop (non-zero income). ${MONEY_BASIS}`}
          caveats={[
            "Income recall is self-reported and may underestimate expenses, inflating net income.",
          ]}
        />
      </ChartContainer>

      {/* ── 3. Yield per Acre (from crop records) ── */}
      {!cropDataLoading && detailedCropStats.length > 0 && (
        <ChartContainer
          title="Yield per Acre by Crop"
          subtitle="Mean of growers' per-acre yield, each crop in its own unit — Baseline → Midline"
          tableData={detailedCropStats.map((c) => ({
            Crop: c.name,
            Unit: YIELD_UNIT[c.crop],
            Baseline: c.baseline.yieldN > 0 ? fmtN(c.baseline.avgYield, 1) : "N/A",
            Midline: c.midline.yieldN > 0 ? fmtN(c.midline.avgYield, 1) : noMidlineValue(c.crop),
            "Change %": c.baseline.yieldN > 0 && c.midline.yieldN > 0
              ? `${pctChange(c.baseline.avgYield, c.midline.avgYield)?.toFixed(1)}%`
              : "n/a",
            "Baseline n": c.baseline.yieldN,
            "Midline n": c.midline.yieldN,
          }))}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-[9px] font-mono">
              <thead>
                <tr className="border-b border-[var(--border-primary)]">
                  <th className="text-left p-1.5 text-[var(--text-tertiary)] font-semibold">Crop</th>
                  <th className="text-right p-1.5 text-[var(--text-tertiary)] font-semibold">Baseline</th>
                  <th className="text-right p-1.5 text-[var(--text-tertiary)] font-semibold">Midline</th>
                  <th className="text-right p-1.5 text-[var(--text-tertiary)] font-semibold">Change</th>
                </tr>
              </thead>
              <tbody>
                {detailedCropStats.map((c) => (
                  <tr key={c.crop} className="border-b border-[var(--border-primary)] border-opacity-50">
                    <td className="p-1.5">
                      <div className="font-semibold" style={{ color: c.color }}>{c.name}</div>
                      <div className="text-[7px] text-[var(--text-tertiary)]">{c.crop === "mint" ? "2024 litres/acre, 2026 kg/acre" : YIELD_UNIT[c.crop]}</div>
                    </td>
                    <td className="text-right p-1.5">
                      <div className="text-[var(--text-secondary)]">{c.baseline.yieldN > 0 ? fmtN(c.baseline.avgYield, 1) : "N/A"}</div>
                      <div className="text-[7px] text-[var(--text-tertiary)]">n={c.baseline.yieldN}</div>
                    </td>
                    <td className="text-right p-1.5">
                      {c.midline.yieldN > 0 ? (
                        <>
                          <div className="font-bold text-[var(--text-primary)]">{fmtN(c.midline.avgYield, 1)}</div>
                          <div className="text-[7px] text-[var(--text-tertiary)]">n={c.midline.yieldN}</div>
                        </>
                      ) : (
                        <div className="italic text-[var(--text-tertiary)]">{noMidlineValue(c.crop)}</div>
                      )}
                    </td>
                    <td className="text-right p-1.5">
                      {c.baseline.yieldN > 0 && c.midline.yieldN > 0 ? (
                        <ChangeIndicator
                          value={c.midline.avgYield - c.baseline.avgYield}
                          format="index"
                          size="sm"
                          percentChange={pctChange(c.baseline.avgYield, c.midline.avgYield)}
                        />
                      ) : (
                        <span className="text-[var(--text-tertiary)]">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <MethodNote
            summary={`Mean of each grower's reported per-acre yield: mint in kg/acre, rice, potato and mustard in quintals/acre. n = growers with a yield value. ${MINT_YIELD_CAVEAT}`}
            caveats={[
              "Units differ by crop, so compare within a row, not across rows.",
              "Wheat area and yield were not asked in 2026; its net income comparison stands.",
              "Yield recall may be less accurate than formal crop-cut measurements. Seasonal/weather differences between rounds affect comparability.",
            ]}
          />
        </ChartContainer>
      )}

      {/* ── 4. Avg Expenses Dumbbell ── */}
      {!cropDataLoading && detailedCropStats.length > 0 && (
        <ChartContainer
          title="Avg Expenses by Crop"
          subtitle="Baseline → Midline"
          tableData={detailedCropStats.map((c) => ({
            Crop: c.name,
            "Baseline Expenses": fmt$(c.baseline.avgExpenses, "baseline"),
            "Midline Expenses": fmt$(c.midline.avgExpenses, "midline"),
            "Change": fmtDiff$(c.baseline.avgExpenses, c.midline.avgExpenses),
            "Baseline n": c.baseline.expensesN,
            "Midline n": c.midline.expensesN,
          }))}
        >
          <DumbbellChart
            rows={detailedCropStats.map((c) => ({
              label: c.name,
              baseline: toDisplayMoney(c.baseline.avgExpenses, "baseline"),
              midline: toDisplayMoney(c.midline.avgExpenses, "midline"),
              color: c.color,
            }))}
            formatter={(v) => formatDisplayMoney(v)}
            height={detailedCropStats.length * 44 + 24}
          />
          <MethodNote
            summary={`Average season expenses per crop per grower. Includes input costs, labour, and other crop-specific expenditures. ${MONEY_BASIS}`}
            caveats={[
              "2024 expenses are gross crop income minus net crop income; the 2024 source recorded cost per bigha, not a season total.",
              "Expenses are often underreported in farmer recall surveys. Rising expenses may indicate increased investment rather than inefficiency.",
            ]}
          />
        </ChartContainer>
      )}

      {/* ── 5. Avg Acreage Dumbbell ── */}
      {!cropDataLoading && detailedCropStats.length > 0 && (
        <ChartContainer
          title="Avg Acreage per Grower"
          subtitle="Baseline → Midline"
          tableData={detailedCropStats.map((c) => ({
            Crop: c.name,
            "Baseline Acres": c.baseline.acreN > 0 ? fmtN(c.baseline.avgAcre, 2) : "N/A",
            "Midline Acres": c.midline.acreN > 0 ? fmtN(c.midline.avgAcre, 2) : noMidlineValue(c.crop),
            "Change %": c.baseline.acreN > 0 && c.midline.acreN > 0
              ? `${pctChange(c.baseline.avgAcre, c.midline.avgAcre)?.toFixed(1)}%`
              : "n/a",
            "Baseline n": c.baseline.acreN,
            "Midline n": c.midline.acreN,
          }))}
        >
          <DumbbellChart
            rows={acreageRows.map((c) => ({
              label: c.name,
              baseline: c.baseline.avgAcre,
              midline: c.midline.avgAcre,
              color: c.color,
            }))}
            formatter={(v) => `${fmtN(v, 2)} ac`}
            height={acreageRows.length * 44 + 24}
          />
          <MethodNote
            summary="Average cultivated acreage per grower for each crop; n = growers with an area value. Changes may reflect crop switching, land expansion, or consolidation."
            caveats={acreageRows.length < detailedCropStats.length
              ? ["Wheat area was not asked in 2026, so wheat has no bar."]
              : undefined}
          />
        </ChartContainer>
      )}

      {/* ── 6. Income Composition Share ── */}
      <ChartContainer
        title="Crop Income Share"
        subtitle="% of total crop income by crop"
        tableData={incomeComposition.baseline.map((bc, i) => ({
          Crop: bc.name,
          "Baseline %": `${fmtN(bc.share, 1)}%`,
          "Midline %": `${fmtN(incomeComposition.midline[i]?.share ?? 0, 1)}%`,
          "Shift": `${fmtN((incomeComposition.midline[i]?.share ?? 0) - bc.share, 1)}pp`,
        }))}
      >
        <div className="space-y-2 px-2">
          {["baseline", "midline"].map((round) => {
            const shares = round === "baseline" ? incomeComposition.baseline : incomeComposition.midline;
            return (
              <div key={round}>
                <div className="text-[9px] font-semibold text-[var(--text-tertiary)] uppercase mb-1">
                  {round === "baseline" ? "Baseline" : "Midline"}
                </div>
                <div className="flex h-5 rounded-sm overflow-hidden">
                  {shares
                    .filter((s) => s.share > 0)
                    .map((s) => (
                      <div
                        key={s.crop}
                        className="flex items-center justify-center text-[7px] font-bold text-white"
                        style={{ width: `${Math.max(s.share, 3)}%`, backgroundColor: s.color }}
                        title={`${s.name}: ${fmtN(s.share, 1)}%`}
                      >
                        {s.share > 8 ? `${s.name} ${fmtN(s.share, 0)}%` : ""}
                      </div>
                    ))}
                </div>
              </div>
            );
          })}
          {/* legend */}
          <div className="flex flex-wrap gap-2 mt-1">
            {incomeComposition.baseline.filter((s) => s.share > 0 || (incomeComposition.midline.find((m) => m.crop === s.crop)?.share ?? 0) > 0).map((s) => (
              <div key={s.crop} className="flex items-center gap-1 text-[8px] text-[var(--text-secondary)]">
                <div className="w-2 h-2 rounded-sm" style={{ backgroundColor: s.color }} />
                {s.name}
              </div>
            ))}
          </div>
        </div>
        <MethodNote
          summary="Each crop's share of total positive crop income. Negative net incomes are floored at zero for share calculation. Shift in share reflects changing crop economics."
        />
      </ChartContainer>

      {/* ── 7. Grower Count Changes ── */}
      <ChartContainer
        title="Grower Participation"
        subtitle="Farmer count per crop — Baseline vs Midline"
        tableData={growerData}
      >
        <BarChartComponent
          data={growerData}
          dataKey="Midline"
          nameKey="name"
          series={[
            { key: "Baseline", label: "Baseline", color: "#6F42C1", opacity: 0.4 },
            { key: "Midline", label: "Midline", color: "#00A17D" },
          ]}
          height={180}
          tooltipTitle="Grower Count"
        />
        <MethodNote
          summary="Number of farmers with non-zero acreage or income for each crop. Changes reflect crop adoption or abandonment between rounds."
        />
      </ChartContainer>

      {/* ── 8. Radar Overlay ── */}
      <ChartContainer
        title="Crop Income Radar"
        subtitle="Baseline vs Midline overlay"
      >
        <RadarChartComponent
          data={radarData}
          dataKeys={[
            { key: "Baseline", color: "#007BFF", label: "Baseline" },
            { key: "Midline", color: "#00A17D", label: "Midline" },
          ]}
          height={260}
        />
        <MethodNote
          summary="Radar overlay: each axis represents mean net income for one crop. Baseline (blue) vs Midline (green) — outward expansion indicates income growth."
        />
      </ChartContainer>

      {/* ── 9. Per-Group Crop Income Table ── */}
      {groupCropData.length > 0 && (
        <ChartContainer
          title="Income by Crop × Treatment Group"
          subtitle="Avg net income per crop, split by group"
          tableData={groupCropData.flatMap((c) =>
            c.groups.map((g) => ({
              Crop: c.name,
              Group: g.group,
              "Baseline Income": fmt$(g.bIncome, "baseline"),
              "Midline Income": fmt$(g.mIncome, "midline"),
              "Change": fmtDiff$(g.bIncome, g.mIncome),
              "Baseline Growers": g.bGrowers,
              "Midline Growers": g.mGrowers,
            }))
          )}
        >
          <div className="overflow-x-auto">
            <table className="w-full text-[9px] font-mono">
              <thead>
                <tr className="border-b border-[var(--border-primary)]">
                  <th className="text-left p-1.5 text-[var(--text-tertiary)] font-semibold">Crop</th>
                  {visibleGroups.map((g) => (
                    <th key={g} className="text-right p-1.5 font-semibold" style={{ color: GROUP_COLORS[g] }}>
                      {g}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groupCropData.map((c) => (
                  <tr key={c.crop} className="border-b border-[var(--border-primary)] border-opacity-50">
                    <td className="p-1.5 font-semibold text-[var(--text-primary)]">{c.name}</td>
                    {c.groups.map((g) => (
                      <td key={g.group} className="text-right p-1.5">
                        <div className="text-[var(--text-primary)]">{fmt$(g.mIncome, "midline")}</div>
                        <ChangeIndicator value={moneyDiff(g.bIncome, g.mIncome)} format="currency" size="sm" />
                        <div className="text-[7px] text-[var(--text-tertiary)]">
                          n={g.mGrowers}
                        </div>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <MethodNote
            summary="Per-crop income broken down by treatment group. n = grower count in that group. Groups are not randomly assigned — between-group differences may reflect selection effects."
          />
        </ChartContainer>
      )}

      {/* ── 10. Mint Practice Adoption ── */}
      {(mintAdoption.bCount > 0 || mintAdoption.mCount > 0) && (
        <ChartContainer
          title="Mint Practice Adoption Rate"
          subtitle="Mean share of recommended mint practices adopted (2024: 31 generic practices; 2026: 17 Tanager practices), so the two rounds are not like for like"
        >
          <div className="flex items-center gap-4 p-3">
            <div className="flex-1">
              <div className="text-[9px] text-[var(--text-tertiary)] uppercase">Baseline</div>
              <div className="text-lg font-bold font-mono text-[#007BFF]">
                {fmtN(mintAdoption.bRate, 1)}%
              </div>
              <div className="text-[8px] text-[var(--text-tertiary)] font-mono">n={mintAdoption.bCount}</div>
            </div>
            <div className="text-lg font-mono text-[var(--text-tertiary)]">→</div>
            <div className="flex-1">
              <div className="text-[9px] text-[var(--text-tertiary)] uppercase">Midline</div>
              <div className="text-lg font-bold font-mono text-[#00A17D]">
                {fmtN(mintAdoption.mRate, 1)}%
              </div>
              <div className="text-[8px] text-[var(--text-tertiary)] font-mono">n={mintAdoption.mCount}</div>
            </div>
            <div className="flex-1 text-center">
              <div className="text-[9px] text-[var(--text-tertiary)] uppercase">Change</div>
              <ChangeIndicator
                value={mintAdoption.mRate - mintAdoption.bRate}
                format="number"
                percentChange={pctChange(mintAdoption.bRate, mintAdoption.mRate)}
              />
            </div>
          </div>
          <MethodNote
            summary="Mint practice adoption: mean of individual farmer adoption scores (0–1 scale) reflecting uptake of recommended agronomic practices for mentha cultivation."
          />
        </ChartContainer>
      )}

      {/* ── 11. Crop × Metric Heatmap Matrix ── */}
      {!cropDataLoading && detailedCropStats.length > 0 && (
        <ChartContainer
          title="Crop Performance Matrix"
          subtitle="Hover to compare — colour intensity encodes magnitude of change"
          tableData={detailedCropStats.flatMap((c) => [
            { Crop: c.name, Metric: "Avg Net Income", Baseline: fmt$(c.baseline.avgNetIncome, "baseline"), Midline: fmt$(c.midline.avgNetIncome, "midline"), Change: fmtDiff$(c.baseline.avgNetIncome, c.midline.avgNetIncome) },
            { Crop: c.name, Metric: "Median Income", Baseline: fmt$(c.baseline.medianNetIncome, "baseline"), Midline: fmt$(c.midline.medianNetIncome, "midline"), Change: fmtDiff$(c.baseline.medianNetIncome, c.midline.medianNetIncome) },
            { Crop: c.name, Metric: `Yield/Acre (${YIELD_UNIT[c.crop]})`, Baseline: c.baseline.yieldN > 0 ? fmtN(c.baseline.avgYield, 1) : "N/A", Midline: c.midline.yieldN > 0 ? fmtN(c.midline.avgYield, 1) : noMidlineValue(c.crop), Change: c.baseline.yieldN > 0 && c.midline.yieldN > 0 ? `${pctChange(c.baseline.avgYield, c.midline.avgYield)?.toFixed(1) ?? "n/a"}%` : "n/a" },
            { Crop: c.name, Metric: "Avg Acreage", Baseline: c.baseline.acreN > 0 ? fmtN(c.baseline.avgAcre, 2) : "N/A", Midline: c.midline.acreN > 0 ? fmtN(c.midline.avgAcre, 2) : noMidlineValue(c.crop), Change: c.baseline.acreN > 0 && c.midline.acreN > 0 ? fmtN(c.midline.avgAcre - c.baseline.avgAcre, 2) : "n/a" },
            { Crop: c.name, Metric: "Avg Expenses", Baseline: fmt$(c.baseline.avgExpenses, "baseline"), Midline: fmt$(c.midline.avgExpenses, "midline"), Change: fmtDiff$(c.baseline.avgExpenses, c.midline.avgExpenses) },
            { Crop: c.name, Metric: "Growers", Baseline: `${c.baseline.growers}`, Midline: `${c.midline.growers}`, Change: `${c.midline.growers - c.baseline.growers}` },
          ])}
        >
          <CropMetricMatrix
            rows={detailedCropStats.map((c) => ({
              crop: c.name,
              cropColor: c.color,
              metrics: [
                {
                  key: "avgNetIncome", label: "Avg Net Income",
                  baseline: toDisplayMoney(c.baseline.avgNetIncome, "baseline"), midline: toDisplayMoney(c.midline.avgNetIncome, "midline"),
                  change: moneyDiff(c.baseline.avgNetIncome, c.midline.avgNetIncome),
                  pctChange: c.baseline.avgNetIncome ? moneyPctChange(c.baseline.avgNetIncome, c.midline.avgNetIncome) : null,
                  format: "currency" as const, higherIsBetter: true,
                },
                {
                  key: "medianIncome", label: "Median Income",
                  baseline: toDisplayMoney(c.baseline.medianNetIncome, "baseline"), midline: toDisplayMoney(c.midline.medianNetIncome, "midline"),
                  change: moneyDiff(c.baseline.medianNetIncome, c.midline.medianNetIncome),
                  pctChange: c.baseline.medianNetIncome ? moneyPctChange(c.baseline.medianNetIncome, c.midline.medianNetIncome) : null,
                  format: "currency" as const, higherIsBetter: true,
                },
                ...(c.baseline.yieldN > 0 && c.midline.yieldN > 0 ? [{
                  key: "yieldPerAcre", label: "Yield/acre (mint kg, others q)",
                  baseline: c.baseline.avgYield, midline: c.midline.avgYield,
                  change: c.midline.avgYield - c.baseline.avgYield,
                  pctChange: pctChange(c.baseline.avgYield, c.midline.avgYield) ?? null,
                  format: "number" as const, higherIsBetter: true,
                }] : []),
                ...(c.baseline.acreN > 0 && c.midline.acreN > 0 ? [{
                  key: "avgAcreage", label: "Avg Acreage",
                  baseline: c.baseline.avgAcre, midline: c.midline.avgAcre,
                  change: c.midline.avgAcre - c.baseline.avgAcre,
                  pctChange: pctChange(c.baseline.avgAcre, c.midline.avgAcre) ?? null,
                  format: "area" as const, higherIsBetter: true,
                }] : []),
                {
                  key: "avgExpenses", label: "Avg Expenses",
                  baseline: toDisplayMoney(c.baseline.avgExpenses, "baseline"), midline: toDisplayMoney(c.midline.avgExpenses, "midline"),
                  change: moneyDiff(c.baseline.avgExpenses, c.midline.avgExpenses),
                  pctChange: c.baseline.avgExpenses ? moneyPctChange(c.baseline.avgExpenses, c.midline.avgExpenses) : null,
                  format: "currency" as const, higherIsBetter: false,
                },
                {
                  key: "growers", label: "Grower Count",
                  baseline: c.baseline.growers, midline: c.midline.growers,
                  change: c.midline.growers - c.baseline.growers,
                  pctChange: pctChange(c.baseline.growers, c.midline.growers) ?? null,
                  format: "number" as const, higherIsBetter: true,
                },
              ],
            }))}
          />
          <MethodNote
            summary="Heatmap matrix: colour intensity encodes % change (midline ÷ baseline − 1). Green = improvement, red = decline (reversed for expenses). Grey = insufficient baseline data; — = not asked in that round."
            caveats={[
              MINT_YIELD_CAVEAT,
              "Pre-post descriptive comparison — does not control for secular trends, weather, or confounders. The midline report's matched estimates, not these differences, attribute change to the programme.",
            ]}
          />
        </ChartContainer>
      )}

      {/* loading indicator for crop records */}
      {cropDataLoading && (
        <div className="text-center py-4 text-[var(--text-tertiary)] text-xs animate-pulse">
          Loading detailed crop records…
        </div>
      )}

    </div>
  );
}
