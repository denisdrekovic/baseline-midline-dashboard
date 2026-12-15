"use client";

import { useMemo } from "react";
import type { Farmer, ProjectGroup } from "@/lib/data/types";
import { useData } from "@/providers/DataProvider";
import { useGeo } from "@/providers/GeoProvider";
import { isAboveLIB, isWomenItemPositive } from "@/lib/utils/statistics";
import { formatPercent, formatMoney, formatNumber, moneyDiff, formatLibBenchmark } from "@/lib/utils/formatters";
import { PROJECT_COLORS, WOMEN_EMPOWERMENT_QUESTIONS, WOMEN_QUESTIONS_UNCHANGED, WOMEN_QUESTION_CODES } from "@/lib/data/constants";
import ChangeIndicator from "@/components/ui/ChangeIndicator";
import DumbbellChart from "@/components/charts/DumbbellChart";
import ChartContainer from "@/components/ui/ChartContainer";
import RadarChartComponent from "@/components/charts/RadarChartComponent";
import BarChartComponent from "@/components/charts/BarChartComponent";
import MethodNote from "@/components/ui/MethodNote";

interface WomenComparativeProps {
  data: Farmer[];
  projectFilter?: string;
}

const TREATMENT_GROUPS: ProjectGroup[] = ["T-1", "T-2"];

/* Both rounds asked the same eight influence items (N7 to N14). N8, N9 and N14 were reworded to
 * the first person in 2026 and N7 kept its wording; on the analyst's instruction only N10 to N13
 * are compared item by item. The total score is a new series at midline and is never shown as a change. */
const COMPARED_ITEMS = WOMEN_QUESTIONS_UNCHANGED.map((n) => ({
  n,
  key: `womenQ${n}` as keyof Farmer,
  label: WOMEN_EMPOWERMENT_QUESTIONS[n - 1],
  code: WOMEN_QUESTION_CODES[n - 1],
}));

const SCORE_RULE = `Empowerment score, 0 to 8: one point per item answered positively on ${WOMEN_QUESTION_CODES[0]} to ${WOMEN_QUESTION_CODES[7]} (${WOMEN_EMPOWERMENT_QUESTIONS.join(", ").toLowerCase()}). Positive means equal influence or more on the six influence items, at least somewhat involved on community meetings (N12, 1 = most involved) and significant or complete economic freedom on N14.`;

const REWORDING_NOTE = "N8, N9 and N14 were reworded to the first person in 2026, so the 2024 and 2026 scores are separate series and their levels are not comparable. N7 kept its wording and is omitted from the item comparison on the analyst's instruction.";

function avg(arr: number[]): number {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

function getScore(farmers: Farmer[]): number {
  const scores = farmers.map((f) => f.womenEmpowerment).filter((v): v is number => v != null && isFinite(v));
  return avg(scores);
}

function getFemaleLIBPct(farmers: Farmer[]): number {
  const females = farmers.filter((f) => f.gender === "Female");
  if (!females.length) return 0;
  return (females.filter((f) => isAboveLIB(f.aboveLIB)).length / females.length) * 100;
}

function getGenderGap(farmers: Farmer[]): number {
  const males = farmers.filter((f) => f.gender === "Male");
  const females = farmers.filter((f) => f.gender === "Female");
  const mInc = avg(males.map((f) => f.totalNetIncomeUsd).filter((v): v is number => v != null && isFinite(v)));
  const fInc = avg(females.map((f) => f.totalNetIncomeUsd).filter((v): v is number => v != null && isFinite(v)));
  return mInc > 0 ? ((mInc - fInc) / mInc) * 100 : 0;
}

/** % of the women who answered item womenQ<n> whose answer counts as positive under the score rule. */
function getItemPositivePct(farmers: Farmer[], n: number): number {
  const key = `womenQ${n}` as keyof Farmer;
  const answered = farmers.filter((f) => {
    const v = f[key];
    return typeof v === "string" && v !== "No Answer" && v.trim() !== "";
  });
  if (!answered.length) return 0;
  return (answered.filter((f) => isWomenItemPositive(n, f[key])).length / answered.length) * 100;
}

type Kpi =
  | { kind: "change"; label: string; baseline: number; midline: number; format: "percent" | "currency"; higherIsBetter: boolean }
  | { kind: "series"; label: string; baseline: number; midline: number; note: string }
  | { kind: "midlineOnly"; label: string; midline: number; n: number; note: string };

export default function WomenComparative({ data, projectFilter }: WomenComparativeProps) {
  const { getRound } = useData();
  const { geoFilterRound } = useGeo();

  /* All farmers — for by-group comparisons */
  const baselineFarmers = useMemo(
    () => geoFilterRound(getRound("baseline").farmers),
    [getRound, geoFilterRound]
  );
  const midlineFarmers = useMemo(
    () => geoFilterRound(getRound("midline").farmers),
    [getRound, geoFilterRound]
  );

  /* Project-filtered — for KPIs */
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

  const kpis = useMemo((): Kpi[] => {
    const bFemLIB = getFemaleLIBPct(bFiltered);
    const mFemLIB = getFemaleLIBPct(mFiltered);
    const bGap = getGenderGap(bFiltered);
    const mGap = getGenderGap(mFiltered);
    const bFemInc = avg(bFiltered.filter((f) => f.gender === "Female").map((f) => f.totalNetIncomeUsd).filter((v): v is number => v != null && isFinite(v)));
    const mFemInc = avg(mFiltered.filter((f) => f.gender === "Female").map((f) => f.totalNetIncomeUsd).filter((v): v is number => v != null && isFinite(v)));
    const bWomenInc = avg(bFiltered.map((f) => f.womenIncomeAmountUsd).filter((v) => isFinite(v)));
    const mWomenInc = avg(mFiltered.map((f) => f.womenIncomeAmountUsd).filter((v) => isFinite(v)));
    // wee3 is new at midline and was answered only where an adult woman took the module
    const womenModule = mFiltered.filter((f) => f.womenStartBusiness != null);
    const mBusiness = womenModule.length
      ? (womenModule.filter((f) => f.womenStartBusiness === "Yes").length / womenModule.length) * 100
      : 0;

    return [
      { kind: "series", label: "Empowerment score (0-8)", baseline: getScore(bFiltered), midline: getScore(mFiltered), note: "Separate series: N8, N9 and N14 reworded in 2026" },
      { kind: "change", label: "Female LIB %", baseline: bFemLIB, midline: mFemLIB, format: "percent", higherIsBetter: true },
      { kind: "change", label: "Gender Income Gap", baseline: bGap, midline: mGap, format: "percent", higherIsBetter: false },
      { kind: "change", label: "Female Avg Income", baseline: bFemInc, midline: mFemInc, format: "currency", higherIsBetter: true },
      { kind: "change", label: "Women's Income Contribution", baseline: bWomenInc, midline: mWomenInc, format: "currency", higherIsBetter: true },
      { kind: "midlineOnly", label: "Started a Business (2026)", midline: mBusiness, n: womenModule.length, note: "New item at midline, not asked in 2024" },
    ];
  }, [bFiltered, mFiltered]);

  /* Control = counterfactual — exclude from treatment-focused group comparisons */
  const visibleGroups = useMemo((): ProjectGroup[] => {
    if (!projectFilter || projectFilter === "all") return TREATMENT_GROUPS;
    return [projectFilter as ProjectGroup];
  }, [projectFilter]);

  // Score by group, each round its own series
  const scoreByGroup = useMemo(() => {
    return visibleGroups.map((g) => ({
      name: g,
      "2024": +getScore(baselineFarmers.filter((f) => f.project === g)).toFixed(2),
      "2026": +getScore(midlineFarmers.filter((f) => f.project === g)).toFixed(2),
    }));
  }, [baselineFarmers, midlineFarmers, visibleGroups]);

  // Female LIB by group
  const femaleLIBDumbbell = useMemo(() => {
    return visibleGroups.map((g) => ({
      label: g,
      baseline: getFemaleLIBPct(baselineFarmers.filter((f) => f.project === g)),
      midline: getFemaleLIBPct(midlineFarmers.filter((f) => f.project === g)),
      color: PROJECT_COLORS[g],
    }));
  }, [baselineFarmers, midlineFarmers, visibleGroups]);

  // Item radar (overall — project-filtered)
  const radarData = useMemo(() => {
    return COMPARED_ITEMS.map((q) => ({
      subject: q.label,
      Baseline: +getItemPositivePct(bFiltered, q.n).toFixed(1),
      Midline: +getItemPositivePct(mFiltered, q.n).toFixed(1),
    }));
  }, [bFiltered, mFiltered]);

  // Per-group item changes (table format)
  const groupQuestionData = useMemo(() => {
    return COMPARED_ITEMS.map((q) => {
      const row: Record<string, string | number> = { Question: `${q.code} ${q.label}` };
      for (const g of visibleGroups) {
        const bPct = getItemPositivePct(baselineFarmers.filter((f) => f.project === g), q.n);
        const mPct = getItemPositivePct(midlineFarmers.filter((f) => f.project === g), q.n);
        row[`${g} B`] = +bPct.toFixed(1);
        row[`${g} M`] = +mPct.toFixed(1);
        row[`${g} Δ`] = +(mPct - bPct).toFixed(1);
      }
      return row;
    });
  }, [baselineFarmers, midlineFarmers, visibleGroups]);

  // Item changes bar chart (project-filtered)
  const surveyChanges = useMemo(() => {
    return COMPARED_ITEMS.map((q) => {
      const bPct = getItemPositivePct(bFiltered, q.n);
      const mPct = getItemPositivePct(mFiltered, q.n);
      return { name: q.label, change: +(mPct - bPct).toFixed(1) };
    }).sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  }, [bFiltered, mFiltered]);

  if (!baselineFarmers.length || !midlineFarmers.length) {
    return (
      <div className="text-center py-12 text-[var(--text-tertiary)] text-sm">
        Both baseline and midline data are required for women comparison.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* ── 1. KPIs ── */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2">
        {kpis.map((kpi) => (
          <div key={kpi.label} className="brand-card p-3 space-y-1.5">
            <div className="text-[10px] font-semibold text-[var(--text-tertiary)] uppercase tracking-wider">
              {kpi.label}
            </div>
            {kpi.kind === "change" && (
              <>
                <div className="flex items-baseline gap-2">
                  <span className="text-lg font-bold font-mono text-[var(--text-primary)]" style={{ fontFamily: "var(--font-heading)" }}>
                    {kpi.format === "percent" ? formatPercent(kpi.midline) : formatMoney(kpi.midline, "midline")}
                  </span>
                  <ChangeIndicator value={kpi.format === "currency" ? moneyDiff(kpi.baseline, kpi.midline) : kpi.midline - kpi.baseline} format={kpi.format} higherIsBetter={kpi.higherIsBetter} />
                </div>
                <div className="text-[9px] text-[var(--text-tertiary)] font-mono">
                  was {kpi.format === "percent" ? formatPercent(kpi.baseline) : formatMoney(kpi.baseline, "baseline")}
                </div>
              </>
            )}
            {kpi.kind === "series" && (
              <>
                <div className="flex items-baseline gap-3">
                  <span className="text-[9px] text-[var(--text-tertiary)] font-mono">
                    2024{" "}
                    <span className="text-lg font-bold text-[var(--text-primary)]" style={{ fontFamily: "var(--font-heading)" }}>{kpi.baseline.toFixed(2)}</span>
                  </span>
                  <span className="text-[9px] text-[var(--text-tertiary)] font-mono">
                    2026{" "}
                    <span className="text-lg font-bold text-[var(--text-primary)]" style={{ fontFamily: "var(--font-heading)" }}>{kpi.midline.toFixed(2)}</span>
                  </span>
                </div>
                <div className="text-[9px] text-[var(--text-tertiary)]">{kpi.note}</div>
              </>
            )}
            {kpi.kind === "midlineOnly" && (
              <>
                <div className="flex items-baseline gap-2">
                  <span className="text-lg font-bold font-mono text-[var(--text-primary)]" style={{ fontFamily: "var(--font-heading)" }}>
                    {formatPercent(kpi.midline)}
                  </span>
                  <span className="text-[9px] text-[var(--text-tertiary)] font-mono">of {formatNumber(kpi.n)} women</span>
                </div>
                <div className="text-[9px] text-[var(--text-tertiary)]">{kpi.note}</div>
              </>
            )}
          </div>
        ))}
      </div>

      {/* ── 2. Female LIB by Group — Mars LIB focus first ── */}
      <ChartContainer title="Female LIB Attainment by Group" subtitle="Baseline → Midline"
        tableData={femaleLIBDumbbell.map((d) => ({
          Group: d.label,
          Baseline: formatPercent(d.baseline),
          Midline: formatPercent(d.midline),
          "Change (pp)": formatPercent(d.midline - d.baseline),
        }))}
      >
        <DumbbellChart rows={femaleLIBDumbbell} formatter={(v) => formatPercent(v)} height={160} />
        <MethodNote
          summary={`Female LIB %: share of female respondents whose total net household income is at or above each round's own Living Income Benchmark, scaled to the household's size (${formatLibBenchmark("baseline")}/yr for a six-person household in 2024, ${formatLibBenchmark("midline")}/yr in 2026).`}
          caveats={[
            "Groups are not randomly assigned — differences may reflect selection effects. See Overview tab for DiD estimates.",
          ]}
        />
      </ChartContainer>

      {/* ── 3. Score by Group, two series ── */}
      <ChartContainer title="Empowerment Score by Group (0-8)" subtitle="2024 and 2026 as separate series: N8, N9 and N14 were reworded in 2026, so the levels are not comparable"
        tableData={scoreByGroup.map((d) => ({
          Group: d.name,
          "2024 (0-8)": d["2024"].toFixed(2),
          "2026 (0-8)": d["2026"].toFixed(2),
        }))}
      >
        <BarChartComponent
          data={scoreByGroup}
          dataKey="2026"
          nameKey="name"
          layout="vertical"
          series={[
            { key: "2024", label: "2024", color: "#007BFF", opacity: 0.45 },
            { key: "2026", label: "2026", color: "#00A17D" },
          ]}
          height={scoreByGroup.length * 56 + 40}
          tooltipTitle="Empowerment score"
          tooltipFormatter={(v) => v.toFixed(2)}
          yAxisWidth={60}
        />
        <MethodNote
          summary={SCORE_RULE}
          details={[REWORDING_NOTE]}
        />
      </ChartContainer>

      {/* ── 4. Item Radar ── */}
      <ChartContainer title="Empowerment Dimensions" subtitle="% of women positive on each item — the four items compared between rounds (N10 to N13)"
        tableData={radarData.map((d) => ({
          Dimension: d.subject,
          "Baseline (%)": `${d.Baseline}%`,
          "Midline (%)": `${d.Midline}%`,
          "Change (pp)": `${(d.Midline - d.Baseline).toFixed(1)}pp`,
        }))}
      >
        <RadarChartComponent
          data={radarData}
          dataKeys={[
            { key: "Baseline", color: "#007BFF", label: "Baseline" },
            { key: "Midline", color: "#00A17D", label: "Midline" },
          ]}
          height={280}
        />
        <MethodNote
          summary="Each axis is the % of women who answered the item positively: equal influence or more on children's education (N10), family healthcare (N11) and buying or selling assets (N13); at least somewhat involved in community meetings (N12, where 1 = most involved)."
          details={[REWORDING_NOTE]}
          caveats={[
            "Self-reported empowerment may be subject to social desirability bias — respondents may over-report empowerment.",
          ]}
        />
      </ChartContainer>

      {/* ── 5. Item Changes ── */}
      <ChartContainer title="Survey Response Changes" subtitle="Change in % positive, N10 to N13 (pp)" tableData={surveyChanges}>
        <BarChartComponent data={surveyChanges} dataKey="change" nameKey="name" layout="vertical" color="#00A17D" height={surveyChanges.length * 28 + 40} tooltipTitle="Change" tooltipUnit="pp" />
        <MethodNote
          summary="Change in the percentage of women answering positively (equal influence or more; at least somewhat involved for community meetings) on each of the four comparable items. Bars sorted by absolute change."
          caveats={[
            "Percentage-point change — interpret in context of baseline level (e.g., +5pp from 30% is different from +5pp from 90%).",
          ]}
        />
      </ChartContainer>

      {/* ── 6. Per-Group Item Breakdown ── */}
      <ChartContainer title="Empowerment by Group — Comparable Items" subtitle="Change in % positive per item per group (N10 to N13)" tableData={groupQuestionData}>
        <div className="overflow-x-auto">
          <table className="w-full text-[10px]" role="table">
            <thead>
              <tr className="border-b border-[var(--card-border)]">
                <th className="text-left px-2 py-1.5 font-semibold text-[var(--text-tertiary)] uppercase tracking-wider">Question</th>
                {visibleGroups.map((g) => (
                  <th key={g} className="text-center px-1.5 py-1.5 font-semibold uppercase tracking-wider" style={{ color: PROJECT_COLORS[g] }}>{g} Δ</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {COMPARED_ITEMS.map((q) => (
                <tr key={q.key} className="border-b border-[var(--card-border)] last:border-0">
                  <td className="px-2 py-1.5 text-[var(--text-secondary)]">{q.code} {q.label}</td>
                  {visibleGroups.map((g) => {
                    const bPct = getItemPositivePct(baselineFarmers.filter((f) => f.project === g), q.n);
                    const mPct = getItemPositivePct(midlineFarmers.filter((f) => f.project === g), q.n);
                    const delta = mPct - bPct;
                    return (
                      <td key={g} className="text-center px-1.5 py-1.5">
                        <ChangeIndicator value={delta} format="percent" size="sm" />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <MethodNote
          summary="Per-group breakdown: % of women positive on each of the four comparable items (N10 to N13), split by treatment group. Δ = midline − baseline (pp)."
          caveats={[
            "Groups are not randomly assigned — between-group differences may reflect baseline characteristics rather than intervention impact.",
          ]}
        />
      </ChartContainer>

      <MethodNote
        variant="standalone"
        summary="Women's work hours are not compared between rounds: 2024 recorded them in two-hour bands up to 8 hours or more, 2026 in one-hour bands up to 4 hours or more. Each round's hours are on its own Women tab."
      />
    </div>
  );
}
