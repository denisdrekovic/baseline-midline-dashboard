/**
 * Build the dashboard's midline round from the analyst's final household file.
 *
 * Inputs
 *   1. Midline_Household_Data_Final_<date>.csv — Azfar Karim's final household
 *      file, the same file the midline report uses. It carries every
 *      analytical variable (incomes with the late-October cleaning rules,
 *      the living income benchmark flags against the LIB study 2026 figure,
 *      the 1,013-household panel, GAP, FPC, finance, women's scores, segments).
 *      Its contents govern; nothing analytical is recomputed here.
 *   2. The Heurista csv_package data export of the same study. It supplies
 *      only what the final file leaves out: the household's GPS point, the
 *      village and block as the form recorded them, and the raw questionnaire
 *      answers behind the women's module and the Midline tab (Likert items,
 *      hours buckets, multi-select lists, quality status).
 *
 * Rows are joined on the household id (the trailing digits of midline_id and
 * of Heurista's hhid_baseline). Households that the frame did not list have
 * no id in either file; they are joined on a fingerprint of raw answers
 * (age, gender, caste, household size, programme history and the four crop
 * areas in bigha). A final-file row with no Heurista counterpart keeps its
 * analytical values and gets no coordinates and no raw answers.
 *
 * The repository is public, so the files written here carry no direct
 * identifiers: no names, phone numbers or free text, coordinates rounded to
 * two decimals (about a kilometre), and no Heurista response ids or form keys.
 *
 * Output: src/data/rounds/midline/{farmers.json, extras.json, aggregates.json, crops/*.json}
 * Run:    npx tsx scripts/build-midline.ts <final-household.csv> <heurista-data.csv>
 *
 * Field names, categorical vocabulary and derived indices follow
 * scripts/csv-to-baseline.ts so the two rounds compare like for like.
 * See docs/MIDLINE-DATA-2026.md.
 */
import * as fs from "fs";
import * as path from "path";

const FINAL_INPUT = process.argv[2];
const HEURISTA_INPUT = process.argv[3];
if (!FINAL_INPUT || !HEURISTA_INPUT) {
  console.error("Usage: npx tsx scripts/build-midline.ts <final-household.csv> <heurista-data.csv>");
  process.exit(1);
}
const OUT_DIR = path.join(__dirname, "../src/data/rounds/midline");
const CROPS_DIR = path.join(OUT_DIR, "crops");
const BASELINE_FARMERS = path.join(__dirname, "../src/data/rounds/baseline/farmers.json");

/** USD per INR in the final file (codebook Parameters: Aug 2026 rate, INR 95.5 = USD 1). */
const USD_PER_INR = 0.01047;
/** LIB study 2026 benchmark: INR 433,504 a year for 4 adults + 2 children, scaled by household size / 6. */
const LIB_STUDY_INR_SIX = 433_504;
/** Ids for households not interviewed at baseline start here (baseline ids stop at 2995). */
const NEW_ID_BASE = 100000;

// ── CSV parsing (RFC 4180, multi-line cells) ──────────────────────────────
function parseCSV(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else inQuotes = false;
      } else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  const header = rows[0];
  return rows.slice(1).map((r) => {
    const o: Record<string, string> = {};
    header.forEach((h, j) => { o[h] = r[j] ?? ""; });
    return o;
  });
}

type Row = Record<string, string>;

function num(v: string | undefined): number | null {
  if (v == null || v === "") return null;
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : null;
}
function str(v: string | undefined): string | null {
  if (v == null || v.trim() === "") return null;
  return v.trim();
}
/** 0/1 flags; the final file writes some as "1.0". */
function flag(v: string | undefined): number | null {
  const n = num(v);
  if (n === 1) return 1;
  if (n === 0) return 0;
  if (v === "Yes" || v === "yes" || v === "true") return 1;
  if (v === "No" || v === "no" || v === "false") return 0;
  return null;
}
function usd(inr: number | null): number | null {
  return inr == null ? null : Math.round(inr * USD_PER_INR * 100) / 100;
}
function round2(n: number | null): number | null {
  return n == null ? null : Math.round(n * 100) / 100;
}
function round4(n: number): number { return Math.round(n * 10000) / 10000; }
function list(v: string | undefined): string[] | null {
  const s = str(v);
  if (!s) return null;
  return s.split(";").map((x) => x.trim()).filter(Boolean);
}
function meanFn(arr: number[]): number {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}
function medianFn(arr: number[]): number {
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0;
}
function trailingId(v: string | undefined): number | null {
  const s = str(v);
  if (!s) return null;
  // "2933.0" (a numeric cell) and "01-06-014-2933" (a household code) both end in the id
  const m = s.match(/^\d+(?:\.0+)?$/) ? [s, s.split(".")[0]] : s.match(/(\d+)\s*$/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

// ── Vocabulary bridges to the baseline round ─────────────────────────────
function farmSizeBand(acre: number | null): string | null {
  if (acre == null) return null;
  if (acre <= 2) return "0-2 Acres";
  if (acre <= 2.5) return "2-2.5 Acres";
  if (acre <= 5) return "2.5-5 Acres";
  return ">5 Acres";
}
/** The final file's household income bands, in the baseline file's spelling. */
const INCOME_CATEGORY: Record<string, string> = {
  "below extreme_poverty": "below extreme_poverty",
  "below moderate poverty": "below moderate but above extreme poverty",
  "below moderate but above extreme poverty": "below moderate but above extreme poverty",
  "Moderate Poverty to LIB": "Moderate Poverty to LIB",
  "At or above LIB": "At or above LIB",
};
const GENDER: Record<string, string> = { "1": "Male", "2": "Female" };
/** Final-file segment names to the baseline's six-letter codes (Resource, Productivity, Women). */
function segmentCode(label: string | null): string {
  if (!label) return "No segment";
  const r = label.startsWith("High Resource") ? "HR" : "LR";
  const p = label.includes("High Productivity") ? "HP" : "LP";
  const w = label.includes("High Empowerment") ? "HW" : "LW";
  return `${r}${p}${w}`;
}
/** Likert answers get the baseline's "n. label" form so the women charts read them. */
const INFLUENCE = ["Has no influence", "Has only a little influence", "Has equal influence with others", "Has strong influence over the decisions", "Solely or almost solely makes the decisions"];
const FREEDOM = ["No freedom", "Little freedom", "Some freedom", "Significant freedom", "Complete freedom"];
/** Reversed so that, as in the baseline's Q6, 1 = most involved. */
const INVOLVEMENT_REVERSED = ["Very involved", "Moderately involved", "Somewhat involved", "Rarely involved", "Not involved at all"];
function likert(v: string | undefined, scale: string[]): string | null {
  const s = str(v);
  if (!s) return null;
  const i = scale.indexOf(s);
  return i >= 0 ? `${i + 1}. ${s}` : s;
}
/** Hours buckets become "<midpoint> hours (bucket)" so parseFloat() yields hours. */
function hoursLabel(midpoint: number | null, bucket: string | undefined): string | null {
  const b = str(bucket);
  if (midpoint == null) return b === "Not applicable" ? "0 hours (Not applicable)" : null;
  return `${midpoint} hours (${b ?? ""})`.replace(" ()", "");
}
const PROGRAMME_HISTORY: Record<string, string> = { "1": "Yes, joined in 2017-18", "2": "Yes, joined in 2024 or after", "3": "None" };
const ARM_LABEL: Record<string, string> = { "1": "T-1", "2": "T-2", "3": "Control-T1", "4": "Control-T2" };

/** Enumerator spellings of the same block, folded to the baseline's upper-case names. */
const BLOCK_ALIASES: Record<string, string> = { HAIRDERGARH: "HAIDARGARH", BANIKODAR: "BANI KODAR", BANIKODA: "BANI KODAR", BANIKODR: "BANI KODAR" };
function normaliseBlock(v: string | null): string {
  const u = (v ?? "UNKNOWN").toUpperCase().trim();
  return BLOCK_ALIASES[u] ?? u;
}
/** Top-level numbers to 4 decimals: the file is served whole to the browser. */
function trimNumbers<T extends Record<string, unknown>>(o: T): T {
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (typeof v === "number" && !Number.isInteger(v)) (o as Record<string, unknown>)[k] = Math.round(v * 10000) / 10000;
  }
  return o;
}

// ── Carbon model: identical factors to csv-to-baseline, deterministic noise ──
const ACRES_PER_HA = 2.471;
const CROP_EF_PER_HA: Record<string, number> = { mint: 1.2, rice: 6.09, potato: 7.18, mustard: 1.5, wheat: 1.17 };
const IRRIGATION_EF_PER_HA = 0.48;
const TRANSPORT_EF_PER_HA = 0.15;
const PESTICIDE_EF_PER_HA = 0.08;
const MISC_EF_PER_HA = 0.4;
const TREE_OFFSET_PER_HA = 1.5;
const HOUSEHOLD_PER_CAPITA = 1.5;
let seed = 20261201;
function seededRandom(): number {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}
function perturb(base: number): number { return base * (0.85 + seededRandom() * 0.3); }
function calcCarbonModel(totalAcre: number | null, cropAcres: [string, number][], familyMembers: number | null) {
  const household = familyMembers && familyMembers > 0 ? round4(perturb(HOUSEHOLD_PER_CAPITA * familyMembers)) : null;
  if (!totalAcre || totalAcre <= 0) {
    return { soilCarbon: null, transportation: null, electricity: null, pesticide: null, miscActivities: null, carbonFromTrees: null, carbonFromHousehold: household };
  }
  const totalHa = totalAcre / ACRES_PER_HA;
  let soil = 0;
  let accounted = 0;
  for (const [crop, acres] of cropAcres) {
    if (acres > 0) { soil += CROP_EF_PER_HA[crop] * (acres / ACRES_PER_HA); accounted += acres; }
  }
  const remaining = Math.max(0, totalAcre - accounted);
  if (remaining > 0) soil += 1.26 * (remaining / ACRES_PER_HA);
  return {
    soilCarbon: round4(perturb(soil)),
    transportation: round4(perturb(TRANSPORT_EF_PER_HA * totalHa)),
    electricity: round4(perturb(IRRIGATION_EF_PER_HA * totalHa)),
    pesticide: round4(perturb(PESTICIDE_EF_PER_HA * totalHa)),
    miscActivities: round4(perturb(MISC_EF_PER_HA * totalHa)),
    carbonFromTrees: round4(perturb(TREE_OFFSET_PER_HA * totalHa)),
    carbonFromHousehold: household,
  };
}

// ── Joining the two files ─────────────────────────────────────────────────
function fp(v: string | undefined): string {
  const n = num(v);
  return n == null ? "" : String(Math.round(n * 100) / 100);
}
const HEURISTA_PROGRAMME: Record<string, string> = { "Yes, joined in 2017–18": "1", "Yes, joined in 2024 or after": "2", "None": "3" };
const HEURISTA_GENDER: Record<string, string> = { Male: "1", Female: "2" };
function fingerprintFinal(r: Row): string {
  return [fp(r.age), r.gender, r.caste, fp(r.total_family_members), r.prog_history, fp(r.mint_bigha), fp(r.Potato_bigha), fp(r.rice_bigha), fp(r.mustard_bigha)].join("|");
}
function fingerprintHeurista(h: Row): string {
  return [fp(h.a2), HEURISTA_GENDER[h.a3] ?? h.a3, h.a4, fp(h.a5), HEURISTA_PROGRAMME[h.a8] ?? h.a8, fp(h.d1), fp(h.e2), fp(h.f2), fp(h.g2)].join("|");
}

function joinHeurista(finalRows: Row[], heurista: Row[]) {
  const byId = new Map<number, Row>();
  const byFingerprint = new Map<string, Row[]>();
  for (const h of heurista) {
    const id = trailingId(h.hhid_baseline);
    if (id != null) byId.set(id, h);
    else {
      const k = fingerprintHeurista(h);
      byFingerprint.set(k, [...(byFingerprint.get(k) ?? []), h]);
    }
  }
  const used = new Set<Row>();
  const stats = { byId: 0, byFingerprint: 0, ambiguous: 0, unmatched: 0 };
  const matched = finalRows.map((r) => {
    const id = trailingId(r.midline_id);
    if (id != null && byId.has(id)) { stats.byId++; used.add(byId.get(id)!); return byId.get(id)!; }
    const cands = (byFingerprint.get(fingerprintFinal(r)) ?? []).filter((h) => !used.has(h));
    if (cands.length === 1) { stats.byFingerprint++; used.add(cands[0]); return cands[0]; }
    if (cands.length > 1) {
      // Same raw answers in two interviews: take the one whose form village matches the final file's village.
      const v = (r.village ?? "").trim().toUpperCase();
      const pick = cands.find((h) => (h.village ?? "").trim().toUpperCase() === v) ?? cands[0];
      stats.ambiguous++; used.add(pick); return pick;
    }
    stats.unmatched++;
    return null;
  });
  const heuristaOnly = heurista.filter((h) => !used.has(h)).length;
  return { matched, stats, heuristaOnly };
}

// ── Main ──────────────────────────────────────────────────────────────────
function main() {
  console.log(`Reading final household file ${FINAL_INPUT}`);
  const rows = parseCSV(fs.readFileSync(FINAL_INPUT, "utf-8"));
  console.log(`  ${rows.length} households`);
  console.log(`Reading Heurista export ${HEURISTA_INPUT}`);
  const heurista = parseCSV(fs.readFileSync(HEURISTA_INPUT, "utf-8"));
  console.log(`  ${heurista.length} responses`);
  const { matched, stats, heuristaOnly } = joinHeurista(rows, heurista);
  console.log(`  joined: ${stats.byId} by household id, ${stats.byFingerprint} by fingerprint, ${stats.ambiguous} ambiguous (village used), ${stats.unmatched} without a Heurista record; ${heuristaOnly} Heurista responses not in the final file`);
  const baselineIds = new Set<number>((JSON.parse(fs.readFileSync(BASELINE_FARMERS, "utf-8")) as { id: number }[]).map((f) => f.id));

  const usedIds = new Set<number>();
  let newSeq = 0;
  const farmers = rows.map((r, idx) => {
    const h: Row = matched[idx] ?? {};
    const hasRaw = matched[idx] != null;

    // Identity: a panel household keeps its baseline id (the final file's hhid_2024).
    const hhid2024 = trailingId(r.hhid_2024);
    const panel = r.panel === "1" && hhid2024 != null && baselineIds.has(hhid2024) && !usedIds.has(hhid2024);
    if (r.panel === "1" && !panel) console.warn(`  panel household ${r.midline_id} could not keep its baseline id ${r.hhid_2024}`);
    const id = panel ? hhid2024! : NEW_ID_BASE + ++newSeq;
    usedIds.add(id);

    // Public repository: coordinates to two decimals (about 1 km), enough for the village map
    const gps = (h.a12 || "").split(/\s+/).map((v) => Math.round(Number(v) * 100) / 100);
    const hhSize = num(r.total_family_members);
    const totalAcre = num(r.total_acre);
    const mintAcre = num(r.mint_acre) ?? 0;
    const riceAcre = num(r.rice_acre) ?? 0;
    const potatoAcre = num(r.potato_acre) ?? 0;
    const mustardAcre = num(r.mustard_acre) ?? 0;
    const carbon = calcCarbonModel(totalAcre, [["mint", mintAcre], ["rice", riceAcre], ["potato", potatoAcre], ["mustard", mustardAcre]], hhSize);

    const netUsd = num(r.total_net_income_usd);
    const mintYield = num(r.mint_productivity_kgacre);
    const womenModule = r.women_module_done === "1";
    const trained = r.trained_any === "1";
    const project = str(r.Project) as "T-1" | "T-2" | "Control" | null;
    const villageRaw = h.village === "Other (Specify)" ? str(h.village_2) : str(h.village);
    const blockRaw = h.block === "Other (Specify)" ? str(h.block_2) : str(h.block);
    const womenContributor = flag(r.women_income_contributor);

    return {
      id,
      district: str(r.district) ?? "Barabanki",
      block: normaliseBlock(blockRaw ?? str(r.block)),
      village: (villageRaw ?? str(r.village) ?? "UNKNOWN").toUpperCase(),
      name: `Farmer ${id}`,
      age: num(r.age),
      caste: str(r.caste),
      gender: GENDER[r.gender] ?? str(r.gender),
      lat: Number.isFinite(gps[0]) ? gps[0] : null,
      lon: Number.isFinite(gps[1]) ? gps[1] : null,
      totalFamilyMembers: hhSize,
      totalAcre,
      farmSizeCategory: farmSizeBand(totalAcre),
      segment: segmentCode(str(r.segment)),
      project,
      // Financial (USD at the final file's rate; the file's own *_usd columns where it has them)
      totalIncomeUsd: usd(num(r.total_income_inr)),
      totalExpensesUsd: num(r.total_expenses_usd),
      totalNetIncomeUsd: netUsd,
      netIncomeDaily: netUsd == null ? null : round2(netUsd / 365),
      netIncomeDailyIndividual: netUsd == null || !hhSize ? null : round2(netUsd / 365 / hhSize),
      offFarmDependency: num(r.off_farm_dependency),
      mintNetIncome: num(r.mint_net_income_usd),
      riceNetIncome: num(r.rice_net_income_usd),
      potatoNetIncome: num(r.potato_net_income_usd),
      mustardNetIncome: num(r.mustard_net_income_usd),
      wheatNetIncome: num(r.wheat_net_income_usd),
      otherCropsNetIncome: num(r.other_crops_net_income_usd),
      offFarmNetIncome: num(r.netofffarm_income_usd),
      livestockIncome: usd(num(r.livestock_income_inr)),
      livestockExpenses: usd(num(r.livestock_expenses_inr)),
      offFarmIncome: usd(num(r.offfarm_income)),
      offFarmExpenses: usd((num(r.expenses_offfarm) ?? 0) + (num(r.rent_paid) ?? 0)),
      fixedCostAllCrops: num(r.fixed_cost_all_crops_usd),
      // Indices, defined exactly as in the 2024 baseline file
      resourcesIndex: totalAcre == null ? null : round4(totalAcre / 6),
      productivityIndex: mintYield == null ? null : round4(Math.min(1, mintYield / 100)),
      womenEmpowerment: num(r.women_empowerment),
      // Quality & participation
      qualityOfLife: null,
      targetCropBenefit: null,
      fpcMember: r.fpc_member === "1" ? "1.Yes" : "2.No",
      // Codebook: the baseline's Acesssafetynetyesno and Use_financial_services match
      // Acesssafetynet_blcomp and acesstofinancesourcesyesno at midline (same definitions).
      accessSafetyNet: flag(r.Acesssafetynet_blcomp),
      useFinancialServices: flag(r.acesstofinancesourcesyesno),
      womenIncomeContributor: womenModule && womenContributor != null ? (womenContributor ? "Yes" : "No") : null,
      practiceAdoptRateMint: num(r.GAP_adoptionrate_mint),
      // Headline flag: at or above the LIB study 2026 benchmark for the household's own size
      aboveLIB: r.aboveLIB_study === "1" ? "Yes" : "No",
      incomeCategory: INCOME_CATEGORY[r.income_category_HH] ?? str(r.income_category_HH),
      ownership: flag(r.ownership),
      irrigationSession: null,
      timeChange: null,
      trainingParticipation: trained ? (project === "Control" ? "2. Yes, Other" : "1. Yes, Shubh Mint/ Tannager") : "3. No",
      practiceAdoption: str(r.GAP_adoption_category),
      // Women's module (adult woman respondent), N7..N14 in questionnaire order, raw answers from Heurista
      womenQ1: womenModule ? likert(h.n7, INFLUENCE) ?? "No Answer" : "No Answer",
      womenQ2: womenModule ? likert(h.n8, INFLUENCE) ?? "No Answer" : "No Answer",
      womenQ3: womenModule ? likert(h.n9, INFLUENCE) ?? "No Answer" : "No Answer",
      womenQ4: womenModule ? likert(h.n10, INFLUENCE) ?? "No Answer" : "No Answer",
      womenQ5: womenModule ? likert(h.n11, INFLUENCE) ?? "No Answer" : "No Answer",
      womenQ6: womenModule ? likert(h.n12, INVOLVEMENT_REVERSED) ?? "No Answer" : "No Answer",
      womenQ7: womenModule ? likert(h.n13, INFLUENCE) ?? "No Answer" : "No Answer",
      womenQ8: womenModule ? likert(h.n14, FREEDOM) ?? "No Answer" : "No Answer",
      womenHoursHousehold: womenModule ? hoursLabel(num(r.household_chores), h.n16) : null,
      womenHoursLivestock: womenModule ? hoursLabel(num(r.water_livestock), h.n17) : null,
      womenHoursIncomeGenerating: womenModule ? hoursLabel(num(r.income_generating), h.n18) : null,
      womenActivityParticipation: womenModule ? list(h.n15) : null,
      womenInfoOnTraining: womenModule ? str(h.n19) : null,
      womenInterestedStartBusiness: womenModule ? str(h.n24) : null,
      womenStartBusiness: womenModule ? (str(h.wee3)?.startsWith("Yes") ? "Yes" : str(h.wee3) ? "No" : null) : null,
      womenRateKnowledge: womenModule ? str(h.n22) : null,
      womenIncomeAmountUsd: womenModule ? num(r.women_contribution_USD) : null,
      womenEnterpriseInterested: womenModule ? list(h.n25) : null,
      womenEmpoweredHH: flag(r.women_empowered_hh),
      womenDecisionmaker: flag(r.women_decisionmaker),
      // Sustainability
      ...carbon,
      // ── Midline-only measures (not asked at baseline) ──
      midline: {
        panel,
        arm: ARM_LABEL[r.arm4] ?? str(r.arm4),
        controlType: str(r.control_type),
        t2Cohort: num(r.t2_cohort),
        phase1: flag(r.phase1),
        cluster: str(h.cluster),
        hasRawAnswers: hasRaw,
        inAnalysisSample: r.analysis_sample === "1",
        qualityStatus: str(h["Quality status"]),
        incomeIncomplete: r.income_incomplete === "1",
        negativeIncome: r.neg_total_income === "1",
        excludedUnderBaselineRules: r.bl_rule_exclude === "1",
        programmeHistory: PROGRAMME_HISTORY[r.prog_history] ?? str(r.prog_history),
        householdHead: str(h.a6),
        bighaPerAcre: num(r.bigha_per_acre),
        // Living income readings (the headline is aboveLIB: the LIB study 2026 figure at the household's size)
        libHouseholdInr: round2(num(r.LIB_study_HHsize_inr)),
        libHouseholdUsd: round2(num(r.LIB_basedon_HHsize)),
        libGapInr: round2(num(r.lib_study_gap_inr)),
        libGapUsd: round2(num(r.lib_gap_usd)),
        libGapPct: round2(num(r.lib_gap_pct)),
        aboveLibFlat: flag(r.aboveLIB_study_flat),
        aboveLibConstant2024: flag(r.aboveLIB_basedon_HHsize_2024),
        aboveLib2022Adjusted: flag(r.aboveLIB_2022adj),
        aboveLibProvisional2026: flag(r.aboveLIB_hhsize_2026),
        aboveLibHousehold6: flag(r.above_lib),
        incomeCategoryPerPerson: INCOME_CATEGORY[r.income_category] ?? str(r.income_category),
        onFarmNetIncomeUsd: round2(num(r.on_farm_net_income_usd)),
        wageIncomeUsd: round2(num(r.offfarm_labour_income_usd)),
        otherIncomeUsd: round2(num(r.other_income_usd)),
        netIncomeExStockUsd: round2(num(r.total_net_income_exstock_usd)),
        // Panel: the household's own 2024 record (final file, section S)
        baseline2024: panel ? {
          netIncomeUsd: round2(num(r.bl_total_net_income_usd)),
          netIncomeInr: round2(num(r.bl_total_net_income_inr)),
          aboveLib: flag(r.bl_aboveLIB_2024),
          changeNetIncomeInr: round2(num(r.change_net_income_inr)),
          changeNetIncomeUsd: round2(num(r.change_net_income_usd)),
          incomeImproved: flag(r.income_improved),
          incomeChangePct: round2(num(r.income_change_pct)),
        } : null,
        incomeShares: {
          mint: num(r.share_mint_income), potato: num(r.share_potato_income), rice: num(r.share_rice_income),
          mustard: num(r.share_mustard_income), wheat: num(r.share_wheat_income), otherCrops: num(r.share_other_crops_income),
          livestock: num(r.share_livestock_income), offFarm: num(r.share_offfarm_income),
        },
        mint: {
          acre: round2(mintAcre), yieldKgAcre: round2(mintYield), priceInrKg: round2(num(r.mint_price)),
          priceImputed: flag(r.mint_price_imputed), revenueInr: round2(num(r.mint_income_inr)),
          costInr: round2(num(r.mint_expenses_inr_lastyr)), costPerKgInr: round2(num(r.mint_cost_per_kg)),
          soldToFpc: flag(r.sold_to_fpc), fpcShare: round2(num(r.mint_fpc_share)), fpcPriceInrKg: round2(num(r.mint_fpc_price)),
          otherBuyerPriceInrKg: round2(num(r.mint_other_price)), lossShare: round2(num(r.mint_loss_share)),
          yieldBand: str(r.mint_productivity_category), stockValueInr: round2(num(r.mint_stock_value_inr)),
        },
        crops: {
          riceAcre: round2(riceAcre), riceYieldQAcre: round2(num(r.rice_productivity_quintalacre)),
          potatoAcre: round2(potatoAcre), potatoYieldQAcre: round2(num(r.potato_productivity_quintalacre)),
          mustardAcre: round2(mustardAcre), mustardYieldQAcre: round2(num(r.mustard_productivity_quintalacre)),
          cropMixScore: num(r.crop_mix_score), potatoColdStorage: flag(r.potato_cold_storage),
          riceAwd: flag(r.rice_awd), livestockFarmer: flag(r.livestock_farmer),
        },
        practices: {
          gapScoreMint: num(r.GAP_adoptionscore_mint), gapRatePotato: round2(num(r.GAP_adoptionrate_potato)),
          gapRateRice: round2(num(r.GAP_adoptionrate_rice)), gapRateMustard: round2(num(r.GAP_adoptionrate_mustard)),
          trainingSessions: num(r.training_sessions), advisoryVisits: num(r.advisory_visits), inputsOnTime: str(h.i13),
          knewMintPrice: str(h.j1), transportAccess: flag(r.transport_access), recordsKept: str(h.k1),
          recordsVerified: flag(r.records_verified),
          commonCore: {
            gapAdoptMint: flag(r.cc_gap_adopt_mint), gapAdoptPotato: flag(r.cc_gap_adopt_potato), gapAdoptRice: flag(r.cc_gap_adopt_rice),
            gapAdoptMustard: flag(r.cc_gap_adopt_mustard), inputUtilisation: flag(r.cc_input_util), financialServicesUse: flag(r.cc_fin_usage),
            profitCalculation: flag(r.cc_profit_calc), igaParticipation: flag(r.iga_participation), igaIncomeShare: round2(num(r.iga_income_share)),
          },
        },
        fpc: {
          member: flag(r.fpc_member), attendedMeeting: flag(r.fpc_attended_meeting), satisfied: flag(r.fpc_satisfied),
          rejected: flag(r.fpc_rejected), usedAgService: flag(r.fpc_used_agservice), satisfaction: str(h.m7),
        },
        finance: {
          accessBank: flag(r.fin_access_bank), useBank: flag(r.fin_use_bank), accessKcc: flag(r.fin_access_kcc), useKcc: flag(r.fin_use_kcc),
          accessMfi: flag(r.fin_access_mfi), useMfi: flag(r.fin_use_mfi), accessCoop: flag(r.fin_access_coop), useCoop: flag(r.fin_use_coop),
          accessInformal: flag(r.fin_access_informal), useInformal: flag(r.fin_use_informal), accessInsurance: flag(r.fin_access_ins), useInsurance: flag(r.fin_use_ins),
          borrowedAgri: flag(r.borrowed_agri), insuranceHeld: list(h.h25), safetyNets: list(h.l7),
          safetyNetBaselineDef: flag(r.Acesssafetynet_blcomp), usedAnyService: flag(r.Use_financial_services),
          facedShock: flag(r.faced_shock),
        },
        assets: { score: num(r.Assetscore), owned: list(h.h33), ownsLand: flag(r.own_land), pumpDiesel: flag(r.pump_diesel), pumpOwned: flag(r.pump_owned) },
        water: { mainSource: str(h.c1), boughtWater: str(h.c9), couldNotIrrigate: str(h.c11), shortage: flag(r.water_shortage) },
        groups: { any: flag(r.group_member_any), producer: flag(r.group_producer), women: flag(r.group_women) },
        women: womenModule ? {
          respondentAge: num(h.n2), relationship: str(h.n3), shgMember: str(h.n4), shgYears: num(r.shg_years), shgViaTanager: str(h.n6),
          workloadIndex: round2(num(r.workload)), knowledgeScore: num(r.knowledge_score), attitudeScore: num(r.attitude_score),
          controlsEarnings: flag(r.women_control_earnings), ownsAsset: flag(r.women_owns_asset), monthlyIncomeInr: num(r.women_contribution_monthly_inr),
          saves: flag(r.wee_saves), savesViaShg: flag(r.wee_saves_shg), enterprise: flag(r.wee_enterprise), financialAccount: flag(r.wee_fin_account),
          communityPlanning: flag(r.wee_community), assetsOwned: list(h.n27), enterpriseFactors: list(h.n26),
        } : null,
      },
    };
  });

  const identifying = JSON.stringify(farmers.slice(0, 50)).match(/"(a1|a7|farmer|enu_name|phone|key|midline_id|Respondent)"/);
  if (identifying) throw new Error(`Identifying column ${identifying[1]} leaked into the output`);
  const panelCount = farmers.filter((f) => f.midline.panel).length;
  console.log(`  panel households keeping their baseline id: ${panelCount}; new households: ${farmers.length - panelCount}`);

  // ── Crop files: one record per grower, USD, same shape as the baseline files ──
  type CropCfg = { name: string; flag: string; yieldCol: string | null; acreCol: string | null; incomeInr: string; expensesInr: string; netUsd: string };
  const cropConfigs: CropCfg[] = [
    { name: "mint", flag: "mint_farmer", yieldCol: "mint_productivity_kgacre", acreCol: "mint_acre", incomeInr: "mint_income_inr", expensesInr: "mint_expenses_inr_lastyr", netUsd: "mint_net_income_usd" },
    { name: "rice", flag: "rice_farmer", yieldCol: "rice_productivity_quintalacre", acreCol: "rice_acre", incomeInr: "rice_income_inr", expensesInr: "rice_expenses_inr_lastyr", netUsd: "rice_net_income_usd" },
    { name: "potato", flag: "potato_farmer", yieldCol: "potato_productivity_quintalacre", acreCol: "potato_acre", incomeInr: "revenue_potato", expensesInr: "potato_expenses_inr_lastyr", netUsd: "potato_net_income_usd" },
    { name: "wheat", flag: "wheat_farmer", yieldCol: null, acreCol: null, incomeInr: "wheat_income_inr", expensesInr: "wheat_expenses_inr_lastyr", netUsd: "wheat_net_income_usd" },
    { name: "mustard", flag: "mustard_farmer", yieldCol: "mustard_productivity_quintalacre", acreCol: "mustard_acre", incomeInr: "mustard_income_inr", expensesInr: "mustard_expenses_inr_lastyr", netUsd: "mustard_net_income_usd" },
  ];
  fs.mkdirSync(CROPS_DIR, { recursive: true });
  const cropStats = cropConfigs.map((cfg) => {
    const records = rows
      .map((r, i) => ({ r, f: farmers[i] }))
      .filter(({ r }) => r[cfg.flag] === "1")
      .map(({ r, f }) => ({
        id: f.id,
        group: f.project,
        yield: cfg.yieldCol ? round2(num(r[cfg.yieldCol])) : null,
        acre: cfg.acreCol ? round2(num(r[cfg.acreCol])) : null,
        income: usd(num(r[cfg.incomeInr])),
        expenses: usd(num(r[cfg.expensesInr])),
        netIncome: num(r[cfg.netUsd]),
        crop: cfg.name,
      }));
    fs.writeFileSync(path.join(CROPS_DIR, `${cfg.name}.json`), JSON.stringify(records));
    console.log(`  crops/${cfg.name}.json: ${records.length} growers`);
    const yields = records.map((x) => x.yield).filter((v): v is number => v != null && v > 0);
    const nets = records.map((x) => x.netIncome).filter((v): v is number => v != null && v !== 0);
    const acres = records.map((x) => x.acre).filter((v): v is number => v != null && v > 0);
    const expenses = records.map((x) => x.expenses).filter((v): v is number => v != null && v > 0);
    return {
      crop: cfg.name,
      totalFarmers: records.length,
      avgYield: meanFn(yields),
      avgIncome: meanFn(nets),
      avgExpenses: meanFn(expenses),
      avgNetIncome: meanFn(nets),
      avgAcre: meanFn(acres),
      medianNetIncome: medianFn(nets),
    };
  });

  // ── Aggregates (same keys as the baseline file, plus per-group stats) ──
  const validIncome = farmers.map((f) => f.totalNetIncomeUsd).filter((v): v is number => v != null && v !== 0);
  const districts = [...new Set(farmers.map((f) => f.district))];
  const blocks = [...new Set(farmers.map((f) => f.block))];
  const villages = [...new Set(farmers.map((f) => f.village))].sort();
  const groupStats = (["T-1", "T-2", "Control"] as const).map((g) => {
    const grp = farmers.filter((f) => f.project === g);
    return {
      group: g,
      count: grp.length,
      avgIncome: meanFn(grp.map((f) => f.totalNetIncomeUsd).filter((v): v is number => v != null)),
      avgResources: meanFn(grp.map((f) => f.resourcesIndex).filter((v): v is number => v != null)),
      avgProductivity: meanFn(grp.map((f) => f.productivityIndex).filter((v): v is number => v != null)),
      avgEmpowerment: meanFn(grp.map((f) => f.womenEmpowerment).filter((v): v is number => v != null)),
    };
  });
  const armStats = ["T-1", "T-2", "Control-T1", "Control-T2"].map((arm) => {
    const grp = farmers.filter((f) => f.midline.arm === arm);
    const inc = grp.map((f) => f.totalNetIncomeUsd).filter((v): v is number => v != null);
    return {
      arm,
      count: grp.length,
      panel: grp.filter((f) => f.midline.panel).length,
      meanNetIncomeInr: Math.round(meanFn(inc) / USD_PER_INR),
      medianNetIncomeInr: Math.round(medianFn(inc) / USD_PER_INR),
      aboveLibPct: grp.length ? round2((grp.filter((f) => f.aboveLIB === "Yes").length / grp.length) * 100) : null,
    };
  });
  const qualityCounts: Record<string, number> = {};
  for (const f of farmers) {
    const q = f.midline.qualityStatus ?? "no Heurista record";
    qualityCounts[q] = (qualityCounts[q] ?? 0) + 1;
  }
  const aggregates = {
    totalFarmers: farmers.length,
    totalDistricts: districts.length,
    totalBlocks: blocks.length,
    totalVillages: villages.length,
    avgIncome: meanFn(validIncome),
    medianIncome: medianFn(validIncome),
    avgProductivity: meanFn(farmers.map((f) => f.productivityIndex).filter((v): v is number => v != null)),
    avgWomenEmpowerment: meanFn(farmers.map((f) => f.womenEmpowerment).filter((v): v is number => v != null)),
    districts,
    blocks,
    segments: [],
    projectGroups: groupStats,
    arms: armStats,
    crops: cropStats,
    genders: [...new Set(farmers.map((f) => f.gender))].filter(Boolean),
    castes: [...new Set(farmers.map((f) => f.caste))].filter(Boolean),
    farmSizes: [...new Set(farmers.map((f) => f.farmSizeCategory))].filter(Boolean),
    projects: [...new Set(farmers.map((f) => f.project))].filter(Boolean),
    villages,
    source: {
      system: "I4DI final household file",
      file: path.basename(FINAL_INPUT),
      study: "Midline Survey: Mint Farming & Livelihood Outcomes Assessment (2026)",
      rawAnswersFrom: "Heurista csv_package export of 2026-12-01 (GPS, village, raw questionnaire answers only)",
      surveyYear: 2026,
      usdPerInr: USD_PER_INR,
      benchmark: {
        name: "LIB study 2026 (I4DI, 28 October 2026)",
        inrForSix: LIB_STUDY_INR_SIX,
        usdForSix: round2(LIB_STUDY_INR_SIX * USD_PER_INR),
        basis: "INR 433,504 a year for 4 adults and 2 children at October 2026 prices, scaled by household size / 6; each round's benchmark at the prices of its survey year",
      },
      households: farmers.length,
      analysisSample: farmers.filter((f) => f.midline.inAnalysisSample).length,
      panelHouseholds: panelCount,
      incomeIncomplete: farmers.filter((f) => f.midline.incomeIncomplete).length,
      negativeIncome: farmers.filter((f) => f.midline.negativeIncome).length,
      qualityStatus: qualityCounts,
      join: { ...stats, heuristaOnly },
      rulesSince: "Income rules of 19 to 28 October 2026 (codebook sheet 'Changes to apply'): Tukey outlier caps on yields and costs, land rent and livestock cleaning, PDS rations valued as income in kind, wheat call-backs",
    },
  };

  // The midline-only measures go to their own file so farmers.json stays the size of the
  // baseline's (about 5 MB); the Midline tab joins them back by farmer id.
  const extras: Record<number, unknown> = {};
  const slim = farmers.map((f) => {
    const { midline, ...rest } = f;
    extras[f.id] = midline;
    return trimNumbers(rest);
  });
  fs.writeFileSync(path.join(OUT_DIR, "farmers.json"), JSON.stringify(slim));
  fs.writeFileSync(path.join(OUT_DIR, "extras.json"), JSON.stringify(extras));
  fs.writeFileSync(path.join(OUT_DIR, "aggregates.json"), JSON.stringify(aggregates, null, 2));

  console.log("\n--- VERIFICATION (compare with the codebook sheet 'Check numbers') ---");
  const above = farmers.filter((f) => f.aboveLIB === "Yes").length;
  console.log(`  Households: ${farmers.length} (analysis sample ${aggregates.source.analysisSample}); panel ${panelCount}`);
  console.log(`  Groups: ${groupStats.map((g) => `${g.group}=${g.count}`).join(", ")}`);
  for (const a of armStats) console.log(`  ${a.arm}: ${a.count} households, ${a.panel} panel, mean INR ${a.meanNetIncomeInr}, median INR ${a.medianNetIncomeInr}, ${a.aboveLibPct}% at/above LIB study (own size)`);
  console.log(`  Above LIB study (own household size): ${above} = ${((above / farmers.length) * 100).toFixed(1)}%`);
  console.log(`  Mean net income: $${meanFn(validIncome).toFixed(2)} (INR ${Math.round(meanFn(validIncome) / USD_PER_INR)}); median: $${medianFn(validIncome).toFixed(2)} (INR ${Math.round(medianFn(validIncome) / USD_PER_INR)})`);
  console.log(`  Blocks: ${blocks.join(", ")}`);
  console.log(`  Women module answered: ${farmers.filter((f) => f.womenQ1 !== "No Answer").length}; coordinates: ${farmers.filter((f) => f.lat != null).length}`);
  console.log(`  Quality status: ${JSON.stringify(qualityCounts)}; income incomplete ${aggregates.source.incomeIncomplete}; negative income ${aggregates.source.negativeIncome}`);
}

main();
