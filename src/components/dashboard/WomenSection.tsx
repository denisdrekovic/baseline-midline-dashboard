"use client";

import { useMemo, useState } from "react";
import ChartContainer from "@/components/ui/ChartContainer";
import type { TableRow } from "@/components/ui/ChartContainer";
import KPICard from "@/components/ui/KPICard";
import BarChartComponent from "@/components/charts/BarChartComponent";
import BentoGrid from "@/components/layout/BentoGrid";
import { Heart, Users, Briefcase, Clock } from "lucide-react";
import { mean } from "@/lib/utils/statistics";
import { formatNumber, formatDisplayMoney, toDisplayMoney, moneyCode } from "@/lib/utils/formatters";
import { womenQuestionLabels, PROJECT_COLORS, PROJECT_SHORT } from "@/lib/data/constants";
import { useData } from "@/providers/DataProvider";
import { useMidlineExtras } from "@/hooks/useMidlineExtras";
import { MiniGroupedBarChart, MiniColorBarChart } from "./analytics/shared";
import type { Farmer, MidlineExtras } from "@/lib/data/types";

/** Interactive bar chart for daily hours with hover tooltip */
function HoursBarChart({ data }: { data: { name: string; hours: number; color: string }[] }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const maxHours = Math.max(...data.map((d) => d.hours), 1);

  return (
    <div className="relative flex items-end gap-6 h-28 px-4">
      {data.map((item, i) => {
        const isHovered = hovered === i;
        return (
          <div
            key={item.name}
            className="flex-1 flex flex-col items-center gap-2 cursor-pointer"
            onMouseEnter={() => setHovered(i)}
            onMouseLeave={() => setHovered(null)}
            style={{ opacity: hovered !== null && !isHovered ? 0.4 : 1, transition: "opacity 0.15s" }}
          >
            <span className="text-lg font-bold font-mono" style={{ color: item.color }}>
              {item.hours}h
            </span>
            <div className="relative w-full">
              <div
                className="w-full rounded-t-lg transition-all"
                style={{
                  height: `${Math.max(10, (item.hours / maxHours) * 100)}%`,
                  backgroundColor: item.color,
                  opacity: isHovered ? 1 : 0.7,
                }}
              />
              {/* Floating tooltip on hover */}
              {isHovered && (
                <div
                  className="absolute z-10 pointer-events-none"
                  style={{ bottom: "100%", left: "50%", transform: "translateX(-50%)", marginBottom: 4 }}
                >
                  <div
                    className="px-2.5 py-1.5 rounded-lg whitespace-nowrap"
                    style={{
                      background: "var(--color-surface-1)",
                      border: "1px solid var(--card-border)",
                      boxShadow: "var(--shadow-tooltip)",
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: item.color }} />
                      <span className="text-[11px] font-semibold" style={{ color: "var(--text-primary)" }}>
                        {item.name}
                      </span>
                    </div>
                    <span className="text-[11px] font-mono font-bold mt-0.5 block" style={{ color: "var(--text-primary)" }}>
                      {item.hours} hours/day
                    </span>
                  </div>
                </div>
              )}
            </div>
            <span className="text-xs text-[var(--text-tertiary)] text-center leading-tight">
              {item.name}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Influence level colors and labels (1=no influence → 5=sole decision maker) */
const INFLUENCE_LEVELS = [
  { label: "None", color: "#FB8500" },
  { label: "Little", color: "#FFB703" },
  { label: "Equal", color: "#8ECAE6" },
  { label: "Strong", color: "#00CCCC" },
  { label: "Sole", color: "#00A17D" },
];

/** Stacked 100% bars — full-tab version with larger labels and bars */
function InfluenceStackedBarsLarge({
  data,
}: {
  data: { name: string; levels: number[] }[];
}) {
  return (
    <div className="space-y-2 py-2">
      {data.map((row) => (
        <div key={row.name} className="flex items-center gap-2">
          <div
            className="text-[11px] text-[var(--text-secondary)] shrink-0 text-right"
            style={{ width: 120 }}
          >
            {row.name}
          </div>
          <div className="flex-1 flex h-5 rounded overflow-hidden">
            {row.levels.map(
              (pct, i) =>
                pct > 0 && (
                  <div
                    key={i}
                    className="h-full relative group transition-all duration-300"
                    style={{
                      width: `${pct}%`,
                      background: INFLUENCE_LEVELS[i].color,
                    }}
                  >
                    {pct >= 10 && (
                      <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold text-white/90">
                        {Math.round(pct)}%
                      </span>
                    )}
                  </div>
                )
            )}
          </div>
        </div>
      ))}
      {/* Legend */}
      <div className="flex flex-wrap gap-x-3 gap-y-1 pt-2 justify-center">
        {INFLUENCE_LEVELS.map((l) => (
          <div key={l.label} className="flex items-center gap-1">
            <div
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ background: l.color }}
            />
            <span className="text-[10px] text-[var(--text-tertiary)]">
              {l.label}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function WomenSection({ data }: { data: Farmer[] }) {
  const { activeRound } = useData();
  const questionLabels = womenQuestionLabels(activeRound);
  // KPIs
  // Rates are over the households where an adult woman answered the module
  // (287 baseline and 228 midline households have no module), never over everyone.
  const kpis = useMemo(() => {
    if (!data.length) return null;
    const answered = data.filter((f) => f.womenEmpowerment != null);
    const base = answered.length || data.length;
    const avgEmpowerment = mean(answered.map((f) => f.womenEmpowerment as number));
    const contributors = answered.filter((f) => f.womenIncomeContributor === "Yes").length;
    const contributorPct = (contributors / base) * 100;
    const interestedBusiness = answered.filter(
      (f) => f.womenInterestedStartBusiness === "Yes"
    ).length;
    const businessPct = (interestedBusiness / base) * 100;
    const startedBusiness = answered.filter(
      (f) => f.womenStartBusiness === "Yes"
    ).length;
    const startedPct = base ? (startedBusiness / base) * 100 : 0;

    return { avgEmpowerment, contributorPct, businessPct, startedPct, contributors, interestedBusiness, answered: answered.length };
  }, [data]);

  // 2026 only: the economic empowerment markers the midline asked (savings, accounts,
  // SHG membership, control of earnings), from the midline extras keyed by farmer id.
  const { extras } = useMidlineExtras();
  const wee = useMemo(() => {
    if (activeRound !== "midline" || !extras) return null;
    const rows = data
      .map((f) => ({ f, w: extras[String(f.id)]?.women ?? null, project: f.project }))
      .filter((x): x is { f: Farmer; w: NonNullable<MidlineExtras["women"]>; project: Farmer["project"] } => x.w != null);
    if (!rows.length) return null;
    const share = (pick: (w: NonNullable<MidlineExtras["women"]>) => number | string | null | undefined, yes: number | string = 1, subset = rows) => {
      const known = subset.filter((x) => pick(x.w) != null);
      return known.length ? (known.filter((x) => pick(x.w) === yes).length / known.length) * 100 : 0;
    };
    const markers: { key: string; label: string; short: string; pick: (w: NonNullable<MidlineExtras["women"]>) => number | string | null | undefined; yes: number | string; color: string }[] = [
      { key: "shg", label: "SHG member", short: "SHG", pick: (w) => w.shgMember, yes: "Yes", color: "#FB8500" },
      { key: "saves", label: "Saves regularly", short: "Saves", pick: (w) => w.saves, yes: 1, color: "#8ECAE6" },
      { key: "account", label: "Account in her name", short: "Account", pick: (w) => w.financialAccount, yes: 1, color: "#007BFF" },
      { key: "asset", label: "Owns an asset", short: "Asset", pick: (w) => w.ownsAsset, yes: 1, color: "#FFB703" },
      { key: "enterprise", label: "Runs an enterprise", short: "Enterprise", pick: (w) => w.enterprise, yes: 1, color: "#6F42C1" },
      { key: "planning", label: "Local planning", short: "Planning", pick: (w) => w.communityPlanning, yes: 1, color: "#00CCCC" },
    ];
    const overall = markers.map((m) => ({ name: m.label, value: +share(m.pick, m.yes).toFixed(1), color: m.color }));
    const byGroup = markers.map((m) => {
      const row: Record<string, string | number> = { category: m.short };
      for (const g of ["T-1", "T-2", "Control"] as const) row[g] = +share(m.pick, m.yes, rows.filter((x) => x.project === g)).toFixed(1);
      return row;
    });
    const earners = rows.filter((x) => x.f.womenIncomeContributor === "Yes");
    const shgMembers = rows.filter((x) => x.w.shgMember === "Yes");
    return {
      n: rows.length,
      overall,
      byGroup,
      controlsEarnings: share((w) => w.controlsEarnings, 1, earners),
      earners: earners.length,
      shgViaTanager: share((w) => w.shgViaTanager, "Yes", shgMembers),
      shgMembers: shgMembers.length,
      workload: mean(rows.map((x) => x.w.workloadIndex).filter((v): v is number => v != null)),
    };
  }, [activeRound, extras, data]);

  // 8 survey questions grouped bar (Yes count per question)
  const surveyData = useMemo(() => {
    const qKeys = [
      "womenQ1", "womenQ2", "womenQ3", "womenQ4",
      "womenQ5", "womenQ6", "womenQ7", "womenQ8",
    ] as const;
    // Answers are Likert strings ("3. Has equal influence with others"); a score of 3 or
    // more counts as adequately empowered, as in the comparative view. Q6 (community
    // involvement) is reverse-coded, 1 = most involved.
    return qKeys.map((key, i) => {
      const answered = data.filter((f) => typeof f[key] === "string" && f[key] !== "No Answer" && f[key] !== "");
      const yesCount = answered.filter((f) => {
        const v = f[key] as string;
        if (v === "Yes") return true;
        const score = parseInt(v, 10);
        if (Number.isNaN(score)) return false;
        return key === "womenQ6" ? score <= 3 : score >= 3;
      }).length;
      return {
        name: questionLabels[i] || `Q${i + 1}`,
        yes: yesCount,
        pct: answered.length ? Math.round((yesCount / answered.length) * 100) : 0,
      };
    });
  }, [data, questionLabels]);

  // Hours analysis
  const hoursData = useMemo(() => {
    // Baseline answers are bucket labels ("2. 2 to less than 4 hours"); midline answers
    // carry the bucket midpoint first ("2.5 hours (2 to less than 3 hours)"). Both are read
    // as hours: a "from to less than to" bucket becomes its midpoint, "8 hours or more" 9.
    const parseHours = (val: string | null): number | null => {
      if (!val) return null;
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
    };
    const hoursOf = (pick: (f: Farmer) => string | null) =>
      mean(data.map((f) => parseHours(pick(f))).filter((v): v is number => v != null));

    const household = hoursOf((f) => f.womenHoursHousehold);
    const livestock = hoursOf((f) => f.womenHoursLivestock);
    const incomeGen = hoursOf((f) => f.womenHoursIncomeGenerating);

    return [
      { name: "Household", hours: Math.round(household * 10) / 10, color: "#8ECAE6" },
      { name: "Livestock", hours: Math.round(livestock * 10) / 10, color: "#FFB703" },
      { name: "Income Generating", hours: Math.round(incomeGen * 10) / 10, color: "var(--color-accent)" },
    ];
  }, [data]);

  // Business activity donut
  const businessDonut = useMemo(() => {
    const interested = data.filter((f) => f.womenInterestedStartBusiness === "Yes").length;
    const started = data.filter((f) => f.womenStartBusiness === "Yes").length;
    const neither = data.length - interested;
    return [
      { name: "Started Business", value: started, color: "var(--color-accent)" },
      { name: "Interested", value: Math.max(0, interested - started), color: "#FFB703" },
      { name: "Not Interested", value: Math.max(0, neither), color: "#17A2B8" },
    ];
  }, [data]);

  // Income contribution bar
  const incomeContribution = useMemo(() => {
    const contributors = data.filter((f) => f.womenIncomeContributor === "Yes");
    const nonContributors = data.filter((f) => f.womenIncomeContributor !== "Yes");

    const contribAvg = contributors.length
      ? mean(contributors.filter((f) => f.totalNetIncomeUsd != null).map((f) => f.totalNetIncomeUsd!))
      : 0;
    const nonContribAvg = nonContributors.length
      ? mean(nonContributors.filter((f) => f.totalNetIncomeUsd != null).map((f) => f.totalNetIncomeUsd!))
      : 0;

    return [
      { name: "Contributors", income: Math.round(toDisplayMoney(contribAvg)) },
      { name: "Non-Contributors", income: Math.round(toDisplayMoney(nonContribAvg)) },
    ];
  }, [data]);

  // Decision Influence — full distribution per domain (Q1-Q5, Q7)
  const influenceDistribution = useMemo(() => {
    // The five-point influence questions of the active round (Q6 is an involvement scale, Q8 a freedom scale at midline)
    const keys = ["womenQ1", "womenQ2", "womenQ3", "womenQ4", "womenQ5", "womenQ7"] as const;
    const influenceQs = keys.map((key) => ({ key, label: questionLabels[Number(key.slice(-1)) - 1] }));
    return influenceQs.map(({ label, key }) => {
      const answered = data.filter((f) => f[key] && f[key] !== "No Answer");
      const total = answered.length || 1;
      const levels = ["1", "2", "3", "4", "5"].map((prefix) => {
        const count = answered.filter((f) => (f[key] as string).charAt(0) === prefix).length;
        return +((count / total) * 100).toFixed(1);
      });
      return { name: label, levels };
    });
  }, [data, questionLabels]);

  // Participation in Activities (Q6 — involvement level distribution) — percentages
  const participationData = useMemo(() => {
    const q6Levels = [
      { label: "Very Involved", prefix: "1", color: "#00A17D" },
      { label: "Moderately", prefix: "2", color: "#00CCCC" },
      { label: "Somewhat", prefix: "3", color: "#FFB703" },
      { label: "Rarely", prefix: "4", color: "#FB8500" },
      { label: "Not At All", prefix: "5", color: "#E74C3C" },
    ];
    const answered = data.filter((f) => f.womenQ6 && f.womenQ6 !== "No Answer");
    const total = answered.length || 1;
    return q6Levels
      .map(({ label, prefix, color }) => ({
        name: label,
        value: +((answered.filter((f) => (f.womenQ6 as string).charAt(0) === prefix).length / total) * 100).toFixed(1),
        color,
      }))
      .filter((d) => d.value > 0);
  }, [data]);

  // Table data for each chart
  const surveyTableData: TableRow[] = useMemo(
    () => surveyData.map((d) => ({ Question: d.name, "Yes Count": d.yes, "Yes %": `${d.pct}%` })),
    [surveyData]
  );
  const businessTableData: TableRow[] = useMemo(
    () => businessDonut.map((d) => ({ Category: d.name, Farmers: d.value })),
    [businessDonut]
  );
  const incomeTableData: TableRow[] = useMemo(
    () => incomeContribution.map((d) => ({ Group: d.name, [`Avg Income (${moneyCode()})`]: d.income })),
    [incomeContribution]
  );
  const hoursTableData: TableRow[] = useMemo(
    () => hoursData.map((d) => ({ Activity: d.name, "Avg Hours/Day": d.hours })),
    [hoursData]
  );
  const influenceTableData: TableRow[] = useMemo(
    () => influenceDistribution.map((d) => ({
      Domain: d.name,
      "None %": `${d.levels[0]}%`,
      "Little %": `${d.levels[1]}%`,
      "Equal %": `${d.levels[2]}%`,
      "Strong %": `${d.levels[3]}%`,
      "Sole %": `${d.levels[4]}%`,
    })),
    [influenceDistribution]
  );
  const participationTableData: TableRow[] = useMemo(
    () => participationData.map((d) => ({ Level: d.name, "%": `${d.value}%` })),
    [participationData]
  );

  if (!data.length || !kpis) {
    return <p className="text-sm text-[var(--text-tertiary)] py-8 text-center">No data for this selection.</p>;
  }

  return (
    <div className="space-y-4">
      {/* KPI Cards */}
      <BentoGrid cols={2}>
        <KPICard
          label="Avg Empowerment"
          value={kpis.avgEmpowerment}
          formatter={(n) => `${n.toFixed(1)}/8`}
          icon={<Heart size={16} />}
          accent="#8ECAE6"
        />
        <KPICard
          label="Income Contributors"
          value={kpis.contributorPct}
          formatter={(n) => `${n.toFixed(1)}%`}
          icon={<Users size={16} />}
          accent="#6F42C1"
        />
        <KPICard
          label="Business Interest"
          value={kpis.businessPct}
          formatter={(n) => `${n.toFixed(1)}%`}
          icon={<Briefcase size={16} />}
          accent="#FFB703"
        />
        <KPICard
          label="Started Business"
          value={kpis.startedPct}
          formatter={(n) => `${n.toFixed(1)}%`}
          icon={<Clock size={16} />}
          accent="var(--color-accent)"
        />
      </BentoGrid>

      {/* 2026 economic empowerment markers (midline only) */}
      {wee && (
        <ChartContainer
          title="Women's Economic Empowerment (2026)"
          subtitle={`Savings, accounts, SHG membership and control of earnings, answered by an adult woman in ${formatNumber(wee.n)} households`}
          tableData={wee.byGroup.map((r) => ({ Marker: r.category, "T-1 %": r["T-1"], "T-2 %": r["T-2"], "Control %": r.Control }))}
        >
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-lg px-3 py-2" style={{ background: "var(--card-bg)" }}>
                <div className="text-[9px] uppercase tracking-wider text-[var(--text-tertiary)]">Women earning income</div>
                <div className="text-base font-bold font-mono" style={{ color: "#6F42C1" }}>{formatNumber(wee.earners)}</div>
                <div className="text-[9px] text-[var(--text-tertiary)]">{wee.controlsEarnings.toFixed(0)}% of them decide how it is used</div>
              </div>
              <div className="rounded-lg px-3 py-2" style={{ background: "var(--card-bg)" }}>
                <div className="text-[9px] uppercase tracking-wider text-[var(--text-tertiary)]">SHG members</div>
                <div className="text-base font-bold font-mono" style={{ color: "#FB8500" }}>{formatNumber(wee.shgMembers)}</div>
                <div className="text-[9px] text-[var(--text-tertiary)]">{wee.shgViaTanager.toFixed(0)}% in groups formed via Tanager</div>
              </div>
              <div className="rounded-lg px-3 py-2" style={{ background: "var(--card-bg)" }}>
                <div className="text-[9px] uppercase tracking-wider text-[var(--text-tertiary)]">Workload index</div>
                <div className="text-base font-bold font-mono" style={{ color: "#00A17D" }}>{wee.workload.toFixed(1)}</div>
                <div className="text-[9px] text-[var(--text-tertiary)]">½ chores + water/livestock + paid work, hours/day</div>
              </div>
            </div>
            <MiniColorBarChart data={wee.overall} height={210} layout="vertical" tooltipTitle="% of women" tooltipFormatter={(v) => `${v.toFixed(1)}%`} />
            <MiniGroupedBarChart
              data={wee.byGroup}
              keys={(["T-1", "T-2", "Control"] as const).map((g) => ({ dataKey: g, color: PROJECT_COLORS[g], label: PROJECT_SHORT[g] }))}
              nameKey="category"
              height={170}
              tooltipTitle="% of women, by study group"
              tooltipFormatter={(v) => `${v.toFixed(1)}%`}
            />
          </div>
        </ChartContainer>
      )}

      {/* Charts — only render charts that have meaningful data */}
      <div className="grid gap-3 grid-cols-1">
        {surveyData.some((d) => d.pct > 0) && (
          <ChartContainer
            title={activeRound === "midline" ? "Women's Say in Decisions (2026)" : "Empowerment Survey"}
            subtitle={`% of women with equal influence or more, per question (n = ${formatNumber(kpis.answered)})`}
            tableData={surveyTableData}
          >
            <BarChartComponent
              data={surveyData}
              dataKey="pct"
              nameKey="name"
              layout="vertical"
              color="#8ECAE6"
              height={240}
              tooltipTitle="Survey Responses"
              tooltipFormatter={(v) => `${v}%`}
              tooltipUnit="%"
            />
          </ChartContainer>
        )}

        {businessDonut.some((d) => d.value > 0) && (
          <ChartContainer
            title="Business Activity"
            subtitle="Women's business participation"
            tableData={businessTableData}
          >
            <BarChartComponent
              data={businessDonut}
              dataKey="value"
              nameKey="name"
              layout="vertical"
              colors={businessDonut.map((d) => d.color)}
              height={160}
              tooltipTitle="Business Participation"
              tooltipUnit="farmers"
              tooltipFormatter={(v) => `${v.toLocaleString()} farmers`}
            />
          </ChartContainer>
        )}

        {incomeContribution.some((d) => d.income > 0) && (
          <ChartContainer
            title="Income: Contributors vs Non"
            subtitle="Avg household income comparison"
            tableData={incomeTableData}
          >
            <BarChartComponent
              data={incomeContribution}
              dataKey="income"
              nameKey="name"
              color="#6F42C1"
              height={160}
              tooltipTitle="Income Comparison"
              tooltipFormatter={(v) => formatDisplayMoney(v)}
            />
          </ChartContainer>
        )}

        {/* Decision Influence — stacked 100% bars per domain */}
        {influenceDistribution.length > 0 && (
          <ChartContainer
            title="Women Influence on Decisions"
            subtitle="Distribution of influence levels per decision domain"
            tableData={influenceTableData}
          >
            <InfluenceStackedBarsLarge data={influenceDistribution} />
          </ChartContainer>
        )}

        {/* Participation in Activities (Q6 — community involvement %) */}
        {participationData.length > 0 && (
          <ChartContainer
            title="Participation in Activities"
            subtitle="Community group involvement level (%)"
            tableData={participationTableData}
          >
            <BarChartComponent
              data={participationData}
              dataKey="value"
              nameKey="name"
              layout="vertical"
              colors={participationData.map((d) => d.color)}
              height={180}
              tooltipTitle="Involvement Level"
              tooltipUnit="%"
              tooltipFormatter={(v) => `${v}%`}
            />
          </ChartContainer>
        )}
      </div>

      {/* Hours analysis */}
      <ChartContainer
        title="Average Daily Hours"
        subtitle="Time allocation by activity type"
        tableData={hoursTableData}
      >
        <HoursBarChart data={hoursData} />
      </ChartContainer>
    </div>
  );
}
