"use client";

import { useMemo } from "react";
import { Target, Sprout, Wrench, Landmark, Heart, Droplets, Scale } from "lucide-react";
import type { Farmer, MidlineExtras } from "@/lib/data/types";
import { PROJECT_COLORS, PROJECT_SHORT, GENDER_COLORS } from "@/lib/data/constants";
import { getRoundDef } from "@/lib/data/round-config";
import { formatMoney, formatMoneyFromInr, formatNumber, toDisplayMoney, moneyCode } from "@/lib/utils/formatters";
import { median } from "@/lib/utils/statistics";
import { useMidlineExtras } from "@/hooks/useMidlineExtras";
import {
  Section,
  SubChart,
  MiniColorBarChart,
  MiniGroupedBarChart,
  StatRow,
  type TableRow,
} from "./analytics/shared";

/**
 * What the 2026 midline measured that the 2024 baseline did not. Every number
 * here comes from the Heurista export's calculated variables (see
 * docs/MIDLINE-DATA-2026.md); nothing is modelled.
 */

interface Props {
  data: Farmer[];
}

type WithMidline = Farmer & { midline: MidlineExtras };
const GROUPS = ["T-1", "T-2", "Control"] as const;

function pct(rows: WithMidline[], pred: (f: WithMidline) => boolean): number {
  return rows.length ? (rows.filter(pred).length / rows.length) * 100 : 0;
}
function share(rows: WithMidline[], pick: (m: MidlineExtras) => number | null | undefined): number {
  const answered = rows.filter((f) => pick(f.midline) != null);
  if (!answered.length) return 0;
  return (answered.filter((f) => pick(f.midline) === 1).length / answered.length) * 100;
}
function avg(values: (number | null | undefined)[]): number {
  const v = values.filter((x): x is number => x != null && Number.isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0;
}
function byGroup(rows: WithMidline[], category: string, pick: (f: WithMidline) => number | null | undefined, kind: "share" | "mean" | "median") {
  const entry: Record<string, string | number> = { category };
  for (const g of GROUPS) {
    const grp = rows.filter((f) => f.project === g);
    const vals = grp.map(pick).filter((x): x is number => x != null && Number.isFinite(x));
    let v = 0;
    if (kind === "share") v = vals.length ? (vals.filter((x) => x === 1).length / vals.length) * 100 : 0;
    else if (kind === "mean") v = avg(vals);
    else v = vals.length ? median(vals) : 0;
    entry[g] = +v.toFixed(1);
  }
  return entry;
}
const GROUP_KEYS = GROUPS.map((g) => ({ dataKey: g, color: PROJECT_COLORS[g], label: PROJECT_SHORT[g] }));
const pctFmt = (v: number) => `${v.toFixed(1)}%`;

export default function MidlineSection({ data }: Props) {
  const { extras, error: extrasError } = useMidlineExtras();
  const rows = useMemo<WithMidline[]>(() => {
    if (!extras) return [];
    return data.flatMap((f) => {
      const m = f.midline ?? extras[String(f.id)];
      return m ? [{ ...f, midline: m }] : [];
    });
  }, [data, extras]);
  const round = getRoundDef("midline");

  const sample = useMemo(() => {
    if (!rows.length) return null;
    const panel = rows.filter((f) => f.midline.panel).length;
    const armCounts = ["T-1", "T-2", "Control-T1type", "Control-T2type"].map((arm) => ({
      name: arm,
      value: rows.filter((f) => f.midline.arm === arm).length,
      color: arm.startsWith("Control") ? PROJECT_COLORS.Control : PROJECT_COLORS[arm as "T-1" | "T-2"],
    }));
    const history = ["Yes, joined in 2017–18", "Yes, joined in 2024 or after", "None"].map((h, i) => ({
      name: h.replace("Yes, joined in ", "Joined "),
      value: rows.filter((f) => f.midline.programmeHistory === h).length,
      color: ["#007BFF", "#6F42C1", "#FFB703"][i],
    }));
    return {
      panel,
      newHouseholds: rows.length - panel,
      analysisSample: rows.filter((f) => f.midline.inAnalysisSample).length,
      suspect: rows.filter((f) => f.midline.qualityStatus === "suspect").length,
      incomplete: rows.filter((f) => f.midline.incomeIncomplete).length,
      womenModule: rows.filter((f) => f.midline.women != null).length,
      armCounts,
      history,
    };
  }, [rows]);

  const mint = useMemo(() => {
    if (!rows.length) return null;
    const growers = rows.filter((f) => f.midline.mint.acre != null && f.midline.mint.acre > 0);
    return {
      yieldByGroup: GROUPS.map((g) => byGroup(growers.filter((f) => f.project === g), g, (f) => f.midline.mint.yieldKgAcre, "mean")),
      table: [
        byGroup(growers, "Mint yield (kg/acre, mean)", (f) => f.midline.mint.yieldKgAcre, "mean"),
        byGroup(growers, "Mint oil price (INR/kg, median)", (f) => f.midline.mint.priceInrKg, "median"),
        byGroup(growers, "Cost per kg of oil (INR, median)", (f) => f.midline.mint.costPerKgInr, "median"),
        byGroup(growers, "Mint area (acres, mean)", (f) => f.midline.mint.acre, "mean"),
        byGroup(growers, "Sold to FPC (%)", (f) => f.midline.mint.soldToFpc, "share"),
        byGroup(growers, "Oil via FPC (% of sales)", (f) => f.midline.mint.fpcShare, "mean"),
        byGroup(growers, "Knew price first (%)", (f) => (f.midline.practices.knewMintPrice === "Yes, before selling" ? 1 : f.midline.practices.knewMintPrice ? 0 : null), "share"),
        byGroup(growers, "GAP practices used, of 17 (mean)", (f) => f.midline.practices.gapScoreMint, "mean"),
      ],
      medianYield: median(growers.map((f) => f.midline.mint.yieldKgAcre).filter((v): v is number => v != null)),
      medianPrice: median(growers.map((f) => f.midline.mint.priceInrKg).filter((v): v is number => v != null)),
      fpcSellers: share(growers, (m) => m.mint.soldToFpc),
      fpcPremium: avg(growers.map((f) => (f.midline.mint.fpcPriceInrKg != null && f.midline.mint.otherBuyerPriceInrKg != null ? f.midline.mint.fpcPriceInrKg - f.midline.mint.otherBuyerPriceInrKg : null))),
    };
  }, [rows]);

  const services = useMemo(() => {
    if (!rows.length) return null;
    const bars = [
      { name: "Training or advisory", value: pct(rows, (f) => f.trainingParticipation !== "3. No"), color: "#00CCCC" },
      { name: "Inputs all on time", value: share(rows, (m) => (m.practices.inputsOnTime === "Everything on time" ? 1 : m.practices.inputsOnTime ? 0 : null)), color: "#007BFF" },
      { name: "Transport when needed", value: share(rows, (m) => m.practices.transportAccess), color: "#6F42C1" },
      { name: "Keeps records", value: share(rows, (m) => (m.practices.recordsKept === "No records" ? 0 : m.practices.recordsKept ? 1 : null)), color: "#FFB703" },
      { name: "Records verified", value: share(rows, (m) => m.practices.recordsVerified), color: "#FB8500" },
      { name: "FPC member", value: share(rows, (m) => m.fpc.member), color: "#219EBC" },
      { name: "FPC meeting (members)", value: share(rows.filter((f) => f.midline.fpc.member === 1), (m) => m.fpc.attendedMeeting), color: "#17A2B8" },
    ].map((d) => ({ ...d, value: +d.value.toFixed(1) }));
    const byGroupRows = [
      byGroup(rows, "Training sessions (mean)", (f) => f.midline.practices.trainingSessions, "mean"),
      byGroup(rows, "Advisory visits (mean)", (f) => f.midline.practices.advisoryVisits, "mean"),
      byGroup(rows, "Any training or advisory (%)", (f) => (f.trainingParticipation !== "3. No" ? 1 : 0), "share"),
      byGroup(rows, "FPC member (%)", (f) => f.midline.fpc.member, "share"),
      byGroup(rows, "Keeps farm records (%)", (f) => (f.midline.practices.recordsKept === "No records" ? 0 : f.midline.practices.recordsKept ? 1 : null), "share"),
      byGroup(rows, "Potato GAP adoption (%, mean)", (f) => f.midline.practices.gapRatePotato, "mean"),
      byGroup(rows, "Rice GAP adoption (%, mean)", (f) => f.midline.practices.gapRateRice, "mean"),
    ];
    return { bars, byGroupRows };
  }, [rows]);

  const finance = useMemo(() => {
    if (!rows.length) return null;
    const pairs: [string, (m: MidlineExtras) => number | null, (m: MidlineExtras) => number | null][] = [
      ["Bank", (m) => m.finance.accessBank, (m) => m.finance.useBank],
      ["KCC", (m) => m.finance.accessKcc, (m) => m.finance.useKcc],
      ["Co-op", (m) => m.finance.accessCoop, (m) => m.finance.useCoop],
      ["MFI", (m) => m.finance.accessMfi, (m) => m.finance.useMfi],
      ["Informal", (m) => m.finance.accessInformal, (m) => m.finance.useInformal],
      ["Insurance", (m) => m.finance.accessInsurance, (m) => m.finance.useInsurance],
    ];
    const accessUse = pairs.map(([category, a, u]) => ({ category, access: +share(rows, a).toFixed(1), use: +share(rows, u).toFixed(1) }));
    const safetyNets = ["Subsidised ration (PDS)", "Handouts for cash", "Handouts for food", "Pension (old age, widow, disability)", "Work for food or cash schemes"].map((n, i) => ({
      name: n.replace(" (old age, widow, disability)", ""),
      value: +pct(rows, (f) => (f.midline.finance.safetyNets ?? []).some((x) => x.startsWith(n.slice(0, 12)))).toFixed(1),
      color: ["#00CCCC", "#007BFF", "#6F42C1", "#FFB703", "#FB8500"][i],
    }));
    const insurance = ["Crop insurance (PMFBY)", "Health", "Life", "Livestock", "Accident"].map((n, i) => ({
      name: n.replace("Crop insurance (PMFBY)", "Crop (PMFBY)"),
      value: +pct(rows, (f) => (f.midline.finance.insuranceHeld ?? []).includes(n)).toFixed(1),
      color: ["#00CCCC", "#007BFF", "#6F42C1", "#FFB703", "#FB8500"][i],
    }));
    return {
      accessUse,
      safetyNets,
      insurance,
      borrowedAgri: share(rows, (m) => m.finance.borrowedAgri),
      assetScore: avg(rows.map((f) => f.midline.assets.score)),
      ownsLand: share(rows, (m) => m.assets.ownsLand),
    };
  }, [rows]);

  const women = useMemo(() => {
    const w = rows.filter((f) => f.midline.women != null);
    if (!w.length) return null;
    const flags = [
      { name: "Saves regularly", value: share(w, (m) => m.women?.saves), color: "#8ECAE6" },
      { name: "Saves through an SHG", value: share(w, (m) => m.women?.savesViaShg), color: "#219EBC" },
      { name: "Account or service in her name", value: share(w, (m) => m.women?.financialAccount), color: "#007BFF" },
      { name: "Owns or manages an enterprise", value: share(w, (m) => m.women?.enterprise), color: "#6F42C1" },
      { name: "Took part in local planning", value: share(w, (m) => m.women?.communityPlanning), color: "#00CCCC" },
      { name: "Owns an asset (sole or joint)", value: share(w, (m) => m.women?.ownsAsset), color: "#FFB703" },
      { name: "SHG member", value: pct(w, (f) => f.midline.women?.shgMember === "Yes"), color: "#FB8500" },
    ].map((d) => ({ ...d, value: +d.value.toFixed(1) }));
    const earners = w.filter((f) => f.womenIncomeContributor === "Yes");
    return {
      n: w.length,
      flags,
      byGroupRows: [
        byGroup(w, "Empowerment score, 0-8 (mean)", (f) => f.womenEmpowerment, "mean"),
        byGroup(w, "Saves regularly (%)", (f) => f.midline.women?.saves, "share"),
        byGroup(w, "Account in her name (%)", (f) => f.midline.women?.financialAccount, "share"),
        byGroup(w, "SHG member (%)", (f) => (f.midline.women?.shgMember === "Yes" ? 1 : f.midline.women?.shgMember ? 0 : null), "share"),
        byGroup(w, "Workload index (mean)", (f) => f.midline.women?.workloadIndex, "mean"),
        byGroup(w, "Knowledge of off-farm work, 1-5 (mean)", (f) => f.midline.women?.knowledgeScore, "mean"),
      ],
      earners: earners.length,
      controlsEarnings: share(earners, (m) => m.women?.controlsEarnings),
      shgViaTanager: pct(w.filter((f) => f.midline.women?.shgMember === "Yes"), (f) => f.midline.women?.shgViaTanager === "Yes"),
      workload: avg(w.map((f) => f.midline.women?.workloadIndex)),
    };
  }, [rows]);

  const risk = useMemo(() => {
    if (!rows.length) return null;
    return {
      bars: [
        { name: "Could not irrigate when crops needed water", value: pct(rows, (f) => f.midline.water.couldNotIrrigate === "Yes"), color: "#FB8500" },
        { name: "Bought water or pump time", value: pct(rows, (f) => f.midline.water.boughtWater === "Yes"), color: "#FFB703" },
        { name: "Main pump runs on diesel", value: share(rows, (m) => m.assets.pumpDiesel), color: "#6F42C1" },
        { name: "Owns a pump", value: share(rows, (m) => m.assets.pumpOwned), color: "#007BFF" },
        { name: "Potato put in cold storage", value: share(rows.filter((f) => f.potatoNetIncome !== 0), (m) => m.crops.potatoColdStorage), color: "#00CCCC" },
        { name: "Keeps livestock", value: share(rows, (m) => m.crops.livestockFarmer), color: "#219EBC" },
      ].map((d) => ({ ...d, value: +d.value.toFixed(1) })),
      groundwater: pct(rows, (f) => f.midline.water.mainSource === "Ground water (Borewell/Tubewell)"),
      cropMix: avg(rows.map((f) => f.midline.crops.cropMixScore)),
    };
  }, [rows]);

  const lib = useMemo(() => {
    if (!rows.length) return null;
    const provisional = pct(rows, (f) => f.aboveLIB === "Yes");
    const constant2024 = share(rows, (m) => m.aboveLibConstant2024);
    const household6 = share(rows, (m) => m.aboveLibHousehold6);
    const gaps = rows.filter((f) => f.aboveLIB !== "Yes").map((f) => f.midline.libGapUsd).filter((v): v is number => v != null && v > 0);
    return {
      provisional,
      constant2024,
      household6,
      medianGap: gaps.length ? median(gaps) : 0,
      medianHouseholdLib: median(rows.map((f) => f.midline.libHouseholdUsd).filter((v): v is number => v != null)),
      byGroupRows: [
        byGroup(rows, "Above provisional 2026 LIB, household size (%)", (f) => (f.aboveLIB === "Yes" ? 1 : 0), "share"),
        byGroup(rows, "Above the 2024 LIB held constant (%)", (f) => f.midline.aboveLibConstant2024, "share"),
        byGroup(rows, `Above 6-person 2026 LIB, ${formatMoney(5996, "midline")} (%)`, (f) => f.midline.aboveLibHousehold6, "share"),
        byGroup(rows, `Median LIB gap of those below (${moneyCode()})`, (f) => (f.aboveLIB === "Yes" || f.midline.libGapUsd == null ? null : toDisplayMoney(f.midline.libGapUsd, "midline")), "median"),
      ],
    };
  }, [rows]);

  if (!extras && !extrasError) {
    return <div className="skeleton h-40 rounded-2xl" />;
  }
  if (extrasError) {
    return (
      <div className="brand-card rounded-2xl p-5 text-[11px] text-[var(--text-tertiary)] leading-relaxed">
        The midline measures could not be loaded ({extrasError}). Reload the page to try again.
      </div>
    );
  }
  if (!rows.length) {
    return (
      <div className="brand-card rounded-2xl p-5 text-[11px] text-[var(--text-tertiary)] leading-relaxed">
        No midline households match the current filters. The 2026 midline covers Barabanki only, with its own block and village names.
      </div>
    );
  }

  const groupTable = (r: Record<string, string | number>[]): TableRow[] => r.map((x) => ({ Metric: x.category, "T-1": x["T-1"], "T-2": x["T-2"], Control: x.Control }));

  return (
    <div className="space-y-3">
      <div className="brand-card rounded-2xl p-4 text-[10px] text-[var(--text-tertiary)] leading-relaxed">
        <span className="font-semibold text-[var(--text-secondary)]">This tab always shows the 2026 midline, whichever round is selected.</span>{" "}
        <span className="font-semibold text-[var(--text-secondary)]">Source.</span> {round?.source}. Values are the analyst&apos;s calculated variables from the Heurista
        &quot;Final data analysis&quot; workspace, computed per household exactly as Heurista&apos;s Statistics computes them (USD at {" "}
        0.01047 per INR). Households interviewed at the 2024 baseline keep their baseline id, so panel comparisons join by id.
      </div>

      <Section id="midline-sample" title="Sample and Linkage" icon={<Target size={14} />} description="Who was interviewed in 2026 and how the sample links to the 2024 baseline" expandable
        tableData={sample ? [
          { Metric: "Households", Value: rows.length },
          { Metric: "Interviewed at baseline (panel)", Value: sample.panel },
          { Metric: "New in 2026", Value: sample.newHouseholds },
          { Metric: "In analysis sample", Value: sample.analysisSample },
          { Metric: "Flagged suspect by QC rules", Value: sample.suspect },
          { Metric: "Income missing a component", Value: sample.incomplete },
          { Metric: "Women's module answered", Value: sample.womenModule },
        ] : []}>
        {sample && (
          <>
            <div className="grid grid-cols-2 gap-x-4 px-1">
              <StatRow label="Households" value={formatNumber(rows.length)} />
              <StatRow label="Panel (kept baseline id)" value={formatNumber(sample.panel)} color="#00A17D" sub="linked by id" />
              <StatRow label="New in 2026" value={formatNumber(sample.newHouseholds)} />
              <StatRow label="Analysis sample" value={formatNumber(sample.analysisSample)} sub="arm known" />
              <StatRow label="Flagged suspect (QC)" value={formatNumber(sample.suspect)} color="#FB8500" />
              <StatRow label="Income incomplete" value={formatNumber(sample.incomplete)} color="#FB8500" />
            </div>
            <SubChart title="Analysis arms" tableData={sample.armCounts.map((d) => ({ Arm: d.name, Households: d.value }))}
              expandedContent={<MiniColorBarChart data={sample.armCounts} height={280} tooltipTitle="Households" tooltipUnit="households" />}>
              <MiniColorBarChart data={sample.armCounts} height={120} tooltipTitle="Households" tooltipUnit="households" />
            </SubChart>
            <SubChart title="Programme history (self-reported)" tableData={sample.history.map((d) => ({ History: d.name, Households: d.value }))}
              expandedContent={<MiniColorBarChart data={sample.history} height={280} tooltipTitle="Households" tooltipUnit="households" />}>
              <MiniColorBarChart data={sample.history} height={120} tooltipTitle="Households" tooltipUnit="households" />
            </SubChart>
          </>
        )}
      </Section>

      <Section id="midline-mint" title="Mint Economics" icon={<Sprout size={14} />} description="Yield, price, cost per kg and FPC sales, by study group" expandable tableData={mint ? groupTable(mint.table) : []}>
        {mint && (
          <>
            <div className="grid grid-cols-2 gap-x-4 px-1">
              <StatRow label="Median mint yield" value={`${mint.medianYield.toFixed(0)} kg/acre`} color="#00CCCC" />
              <StatRow label="Median oil price" value={`${formatMoneyFromInr(mint.medianPrice, "midline")}/kg`} color="#FFB703" />
              <StatRow label="Sold any oil to an FPC" value={pctFmt(mint.fpcSellers)} color="#219EBC" />
              <StatRow label="FPC price vs other buyers" value={`${mint.fpcPremium >= 0 ? "+" : ""}${formatMoneyFromInr(mint.fpcPremium, "midline")}/kg`} sub="sold to both" />
            </div>
            <SubChart title="Mint yield by group (kg/acre)" tableData={groupTable(mint.table)}
              expandedContent={<MiniGroupedBarChart data={mint.table} keys={GROUP_KEYS} nameKey="category" height={320} tooltipTitle="Mint economics" />}>
              <MiniGroupedBarChart data={mint.table.slice(0, 1)} keys={GROUP_KEYS} nameKey="category" height={110} tooltipTitle="Mint yield (kg/acre)" />
            </SubChart>
            <SubChart title="FPC sales and market information (%)" tableData={groupTable(mint.table.slice(4, 7))}
              expandedContent={<MiniGroupedBarChart data={mint.table.slice(4, 7)} keys={GROUP_KEYS} nameKey="category" height={280} tooltipTitle="% of mint growers" tooltipFormatter={pctFmt} />}>
              <MiniGroupedBarChart data={mint.table.slice(4, 7)} keys={GROUP_KEYS} nameKey="category" height={130} tooltipTitle="% of mint growers" tooltipFormatter={pctFmt} />
            </SubChart>
          </>
        )}
      </Section>

      <Section id="midline-services" title="Services, Inputs and Practices" icon={<Wrench size={14} />} description="Training, advisory, input timeliness, records and FPC participation" expandable tableData={services ? groupTable(services.byGroupRows) : []}>
        {services && (
          <>
            <SubChart title="Reach of services (% of households)" tableData={services.bars.map((d) => ({ Metric: d.name, "%": d.value }))}
              expandedContent={<MiniColorBarChart data={services.bars} height={300} layout="vertical" tooltipTitle="% of households" tooltipFormatter={pctFmt} />}>
              <MiniColorBarChart data={services.bars} height={190} layout="vertical" tooltipTitle="% of households" tooltipFormatter={pctFmt} />
            </SubChart>
            <SubChart title="Training and advisory by group" tableData={groupTable(services.byGroupRows)}
              expandedContent={<MiniGroupedBarChart data={services.byGroupRows} keys={GROUP_KEYS} nameKey="category" height={320} tooltipTitle="By study group" />}>
              <MiniGroupedBarChart data={services.byGroupRows.slice(0, 2)} keys={GROUP_KEYS} nameKey="category" height={120} tooltipTitle="Sessions and visits in the last 12 months (mean)" />
            </SubChart>
          </>
        )}
      </Section>

      <Section id="midline-finance" title="Finance, Insurance and Safety Nets" icon={<Landmark size={14} />} description="Access against use for each source of finance (KCC = Kisan Credit Card, MFI = microfinance), insurance held and safety-net programmes" expandable
        tableData={finance ? finance.accessUse.map((d) => ({ Source: d.category, "Access %": d.access, "Use %": d.use })) : []}>
        {finance && (
          <>
            <div className="grid grid-cols-2 gap-x-4 px-1">
              <StatRow label="Borrowed for agriculture" value={pctFmt(finance.borrowedAgri)} color="#FB8500" sub="last 12 months" />
              <StatRow label="Asset types owned" value={finance.assetScore.toFixed(1)} sub="of 8" />
              <StatRow label="Owns agricultural land" value={pctFmt(finance.ownsLand)} />
            </div>
            <SubChart title="Access vs use (% of households)" tableData={finance.accessUse.map((d) => ({ Source: d.category, "Access %": d.access, "Use %": d.use }))}
              expandedContent={<MiniGroupedBarChart data={finance.accessUse} keys={[{ dataKey: "access", color: "#8ECAE6", label: "Has access" }, { dataKey: "use", color: "#007BFF", label: "Used it" }]} nameKey="category" height={300} tooltipTitle="Finance" tooltipFormatter={pctFmt} />}>
              <MiniGroupedBarChart data={finance.accessUse} keys={[{ dataKey: "access", color: "#8ECAE6", label: "Has access" }, { dataKey: "use", color: "#007BFF", label: "Used it" }]} nameKey="category" height={140} tooltipTitle="Finance" tooltipFormatter={pctFmt} />
            </SubChart>
            <SubChart title="Insurance held (%)" tableData={finance.insurance.map((d) => ({ Product: d.name, "%": d.value }))}
              expandedContent={<MiniColorBarChart data={finance.insurance} height={280} tooltipTitle="% of households" tooltipFormatter={pctFmt} />}>
              <MiniColorBarChart data={finance.insurance} height={120} tooltipTitle="% of households" tooltipFormatter={pctFmt} />
            </SubChart>
            <SubChart title="Safety-net programmes (%)" tableData={finance.safetyNets.map((d) => ({ Programme: d.name, "%": d.value }))}
              expandedContent={<MiniColorBarChart data={finance.safetyNets} height={280} layout="vertical" tooltipTitle="% of households" tooltipFormatter={pctFmt} />}>
              <MiniColorBarChart data={finance.safetyNets} height={150} layout="vertical" tooltipTitle="% of households" tooltipFormatter={pctFmt} />
            </SubChart>
          </>
        )}
      </Section>

      <Section id="midline-women" title="Women's Economic Empowerment" icon={<Heart size={14} />} description={`Savings, accounts, enterprise, SHG membership and control of earnings, answered by an adult woman (n = ${women ? formatNumber(women.n) : 0}). Empowerment score: influence questions N7 to N14 answered "equal" or more, 0 to 8. Knowledge: self-rated 1 to 5.`} expandable tableData={women ? groupTable(women.byGroupRows) : []}>
        {women && (
          <>
            <div className="grid grid-cols-2 gap-x-4 px-1">
              <StatRow label="Women's module answered" value={formatNumber(women.n)} sub="households" />
              <StatRow label="Women earning income" value={formatNumber(women.earners)} color={GENDER_COLORS.Female} />
              <StatRow label="Of them, decide on their earnings" value={pctFmt(women.controlsEarnings)} color="#00A17D" />
              <StatRow label="SHGs formed via Tanager" value={pctFmt(women.shgViaTanager)} sub="of SHG members" />
            </div>
            <SubChart title="Economic empowerment markers (% of women)" tableData={women.flags.map((d) => ({ Marker: d.name, "%": d.value }))}
              expandedContent={<MiniColorBarChart data={women.flags} height={300} layout="vertical" tooltipTitle="% of women" tooltipFormatter={pctFmt} />}>
              <MiniColorBarChart data={women.flags} height={190} layout="vertical" tooltipTitle="% of women" tooltipFormatter={pctFmt} />
            </SubChart>
            <SubChart title="By study group" tableData={groupTable(women.byGroupRows)}
              expandedContent={<MiniGroupedBarChart data={women.byGroupRows} keys={GROUP_KEYS} nameKey="category" height={320} tooltipTitle="Women, by study group" />}>
              <MiniGroupedBarChart data={women.byGroupRows.slice(1, 4)} keys={GROUP_KEYS} nameKey="category" height={130} tooltipTitle="% of women" tooltipFormatter={pctFmt} />
            </SubChart>
          </>
        )}
      </Section>

      <Section id="midline-risk" title="Water, Energy and Diversification" icon={<Droplets size={14} />} description="Irrigation stress, pump energy, storage and crop mix" expandable tableData={risk ? risk.bars.map((d) => ({ Metric: d.name, "%": d.value })) : []}>
        {risk && (
          <>
            <div className="grid grid-cols-2 gap-x-4 px-1">
              <StatRow label="Groundwater as main source" value={pctFmt(risk.groundwater)} color="#0DCAF0" />
              <StatRow label="Crop types grown" value={risk.cropMix.toFixed(1)} sub="mean of 6" />
            </div>
            <SubChart title="Exposure and assets (% of households)" tableData={risk.bars.map((d) => ({ Metric: d.name, "%": d.value }))}
              expandedContent={<MiniColorBarChart data={risk.bars} height={300} layout="vertical" tooltipTitle="% of households" tooltipFormatter={pctFmt} />}>
              <MiniColorBarChart data={risk.bars} height={180} layout="vertical" tooltipTitle="% of households" tooltipFormatter={pctFmt} />
            </SubChart>
          </>
        )}
      </Section>

      <Section id="midline-lib" title="Living Income, Three Readings" icon={<Scale size={14} />} description="The same 2026 incomes against the PROVISIONAL 2026 benchmark scaled to household size, the 2024 benchmark held constant, and the flat six-person benchmark. The 2026 figure is provisional until the Anker study for Barabanki and Sitapur reports." expandable tableData={lib ? groupTable(lib.byGroupRows) : []}>
        {lib && (
          <>
            <div className="grid grid-cols-2 gap-x-4 px-1">
              <StatRow label="Above provisional 2026 LIB" value={pctFmt(lib.provisional)} color="#FFB703" sub="household size adjusted" />
              <StatRow label="Above 2024 LIB held constant" value={pctFmt(lib.constant2024)} color="#00A17D" sub={`${formatMoney(5439, "baseline")}/yr for 6, by size`} />
              <StatRow label={`Above flat ${formatMoney(5996, "midline")} (6 persons)`} value={pctFmt(lib.household6)} sub={`every household vs ${formatMoney(5996, "midline")}/yr`} />
              <StatRow label="Median gap of those below" value={formatMoney(lib.medianGap, "midline")} color="#FB8500" />
              <StatRow label="Median household benchmark" value={formatMoney(lib.medianHouseholdLib, "midline")} sub="2026, by size" />
            </div>
            <SubChart title="Share above the benchmark, by group (%)" tableData={groupTable(lib.byGroupRows)}
              expandedContent={<MiniGroupedBarChart data={lib.byGroupRows} keys={GROUP_KEYS} nameKey="category" height={320} tooltipTitle="Living income readings" />}>
              <MiniGroupedBarChart data={lib.byGroupRows.slice(0, 3)} keys={GROUP_KEYS} nameKey="category" height={140} tooltipTitle="% above benchmark" tooltipFormatter={pctFmt} />
            </SubChart>
            <p className="text-[9px] text-[var(--text-tertiary)] leading-relaxed px-1">
              The dashboard&apos;s Above LIB flag for 2026 uses the provisional benchmark scaled to household size, the same rule the
              2024 file used. The 2026 benchmark is provisional until the Anker living income study for Barabanki and Sitapur reports.
            </p>
          </>
        )}
      </Section>
    </div>
  );
}
