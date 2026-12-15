export type ProjectGroup = "T-1" | "T-2" | "Control";

export interface Farmer {
  id: number;
  district: string;
  block: string;
  village: string;
  name: string;
  age: number;
  caste: string;
  gender: string;
  lat: number | null;
  lon: number | null;
  totalFamilyMembers: number;
  totalAcre: number;
  farmSizeCategory: string;
  segment: string; // legacy — no longer used for segmentation
  project: ProjectGroup;
  // Financial
  totalIncomeUsd: number | null;
  totalExpensesUsd: number | null;
  totalNetIncomeUsd: number | null;
  netIncomeDaily: number | null;
  netIncomeDailyIndividual: number | null;
  offFarmDependency: number | null;
  // Per-crop net income
  mintNetIncome: number | null;
  riceNetIncome: number | null;
  potatoNetIncome: number | null;
  mustardNetIncome: number | null;
  wheatNetIncome: number | null;
  // Other income
  otherCropsNetIncome: number | null;
  offFarmNetIncome: number | null;
  livestockIncome: number | null;
  livestockExpenses: number | null;
  offFarmIncome: number | null;
  offFarmExpenses: number | null;
  fixedCostAllCrops: number | null;
  // Indices
  resourcesIndex: number;
  productivityIndex: number;
  womenEmpowerment: number;
  // Quality & participation
  qualityOfLife: string;
  targetCropBenefit: string;
  fpcMember: string;
  accessSafetyNet: number;
  useFinancialServices: number;
  womenIncomeContributor: string;
  practiceAdoptRateMint: number | null;
  aboveLIB: string | number;
  incomeCategory: string;
  ownership: number;
  irrigationSession: string;
  timeChange: string;
  trainingParticipation: string;
  practiceAdoption: string;
  // Women empowerment survey
  womenQ1: string;
  womenQ2: string;
  womenQ3: string;
  womenQ4: string;
  womenQ5: string;
  womenQ6: string;
  womenQ7: string;
  womenQ8: string;
  womenHoursHousehold: string;
  womenHoursLivestock: string;
  womenHoursIncomeGenerating: string;
  womenActivityParticipation: string[];
  womenInfoOnTraining: string;
  womenInterestedStartBusiness: string;
  womenStartBusiness: string;
  womenRateKnowledge: string;
  womenIncomeAmountUsd: number;
  womenEnterpriseInterested: string[];
  // Sustainability
  soilCarbon: number | null;
  transportation: number | null;
  electricity: number | null;
  pesticide: number | null;
  miscActivities: number | null;
  carbonFromTrees: number | null;
  carbonFromHousehold: number | null;
  /** Measures only the 2026 midline asked (Heurista midline study); absent on baseline records */
  midline?: MidlineExtras;
}

/** Midline-only measures, grouped by questionnaire module. Flags are 1/0, null when not asked. */
export interface MidlineExtras {
  /** Interviewed at the 2024 baseline; the record keeps its baseline id */
  panel: boolean;
  /** Analysis-plan arm: T-1, T-2, Control-T1, Control-T2 */
  arm: string | null;
  controlType: string | null;
  /** Tanager registry cohort for T-2 (1 = enrolled 2024, 2 and 3 = later) */
  t2Cohort: number | null;
  phase1: number | null;
  cluster: string | null;
  /** False for a final-file household with no Heurista record (no coordinates, no raw answers) */
  hasRawAnswers: boolean;
  inAnalysisSample: boolean;
  qualityStatus: string | null;
  incomeIncomplete: boolean;
  negativeIncome: boolean;
  /** Would have been dropped under the 2024 baseline's cleaning rules (the headline keeps it) */
  excludedUnderBaselineRules: boolean;
  programmeHistory: string | null;
  householdHead: string | null;
  bighaPerAcre: number | null;
  /** LIB study 2026 benchmark for this household's size (INR 433,504 / 6 x members) */
  libHouseholdInr: number | null;
  libHouseholdUsd: number | null;
  libGapInr: number | null;
  libGapUsd: number | null;
  libGapPct: number | null;
  /** Sensitivity readings of the same income against other benchmarks (1 = at or above) */
  aboveLibFlat: number | null;
  aboveLibConstant2024: number | null;
  aboveLib2022Adjusted: number | null;
  aboveLibProvisional2026: number | null;
  aboveLibHousehold6: number | null;
  incomeCategoryPerPerson: string | null;
  onFarmNetIncomeUsd: number | null;
  wageIncomeUsd: number | null;
  otherIncomeUsd: number | null;
  netIncomeExStockUsd: number | null;
  /** The household's own 2024 record, panel households only */
  baseline2024: {
    netIncomeUsd: number | null; netIncomeInr: number | null; aboveLib: number | null;
    changeNetIncomeInr: number | null; changeNetIncomeUsd: number | null; incomeImproved: number | null; incomeChangePct: number | null;
  } | null;
  incomeShares: Record<"mint" | "potato" | "rice" | "mustard" | "wheat" | "otherCrops" | "livestock" | "offFarm", number | null>;
  mint: {
    acre: number | null; yieldKgAcre: number | null; priceInrKg: number | null; priceImputed: number | null;
    revenueInr: number | null; costInr: number | null; costPerKgInr: number | null; soldToFpc: number | null;
    fpcShare: number | null; fpcPriceInrKg: number | null; otherBuyerPriceInrKg: number | null; lossShare: number | null;
    yieldBand: string | null; stockValueInr: number | null;
  };
  crops: {
    riceAcre: number | null; riceYieldQAcre: number | null; potatoAcre: number | null; potatoYieldQAcre: number | null;
    mustardAcre: number | null; mustardYieldQAcre: number | null; cropMixScore: number | null; potatoColdStorage: number | null;
    riceAwd: number | null; livestockFarmer: number | null;
  };
  practices: {
    gapScoreMint: number | null; gapRatePotato: number | null; gapRateRice: number | null; gapRateMustard: number | null;
    trainingSessions: number | null; advisoryVisits: number | null; inputsOnTime: string | null; knewMintPrice: string | null;
    transportAccess: number | null; recordsKept: string | null; recordsVerified: number | null;
    /** Mars Common Core indicators as the final file computes them (thresholds are the codebook's placeholders) */
    commonCore: {
      gapAdoptMint: number | null; gapAdoptPotato: number | null; gapAdoptRice: number | null; gapAdoptMustard: number | null;
      inputUtilisation: number | null; financialServicesUse: number | null; profitCalculation: number | null;
      igaParticipation: number | null; igaIncomeShare: number | null;
    };
  };
  fpc: { member: number | null; attendedMeeting: number | null; satisfied: number | null; rejected: number | null; usedAgService: number | null; satisfaction: string | null };
  finance: {
    accessBank: number | null; useBank: number | null; accessKcc: number | null; useKcc: number | null; accessMfi: number | null; useMfi: number | null;
    accessCoop: number | null; useCoop: number | null; accessInformal: number | null; useInformal: number | null; accessInsurance: number | null;
    useInsurance: number | null; borrowedAgri: number | null; insuranceHeld: string[] | null; safetyNets: string[] | null; safetyNetBaselineDef: number | null;
    usedAnyService: number | null; facedShock: number | null;
  };
  assets: { score: number | null; owned: string[] | null; ownsLand: number | null; pumpDiesel: number | null; pumpOwned: number | null };
  water: { mainSource: string | null; boughtWater: string | null; couldNotIrrigate: string | null; shortage: number | null };
  groups: { any: number | null; producer: number | null; women: number | null };
  women: {
    respondentAge: number | null; relationship: string | null; shgMember: string | null; shgYears: number | null; shgViaTanager: string | null;
    workloadIndex: number | null; knowledgeScore: number | null; attitudeScore: number | null; controlsEarnings: number | null; ownsAsset: number | null;
    monthlyIncomeInr: number | null; saves: number | null; savesViaShg: number | null; enterprise: number | null; financialAccount: number | null;
    communityPlanning: number | null; assetsOwned: string[] | null; enterpriseFactors: string[] | null;
  } | null;
}

export interface CropRecord {
  id: number; // farmer id (joins to Farmer.id)
  yield: number;
  acre: number;
  income: number;
  expenses: number;
  netIncome: number;
  crop: string;
  /** Project group (T-1 / T-2 / Control) — present on baseline records */
  group?: string;
  /** True when the row sits in an equal-netIncome run where farmer attribution can permute */
  joinAmbiguous?: boolean;
}

export interface ProjectGroupStat {
  group: ProjectGroup;
  count: number;
  avgIncome: number;
  avgResources: number;
  avgProductivity: number;
  avgEmpowerment: number;
}

export interface CropStat {
  crop: string;
  totalFarmers: number;
  avgYield: number;
  avgIncome: number;
  avgExpenses: number;
  avgNetIncome: number;
  avgAcre: number;
  medianNetIncome: number;
}

export interface Aggregates {
  totalFarmers: number;
  totalDistricts: number;
  totalBlocks: number;
  totalVillages: number;
  avgIncome: number;
  medianIncome: number;
  avgProductivity: number;
  avgWomenEmpowerment: number;
  districts: string[];
  blocks: string[];
  /** Present on rounds built by scripts/heurista-to-midline.ts; the baseline file carries legacy `segments` instead */
  projectGroups?: ProjectGroupStat[];
  crops: CropStat[];
  genders: string[];
  castes: string[];
  farmSizes: string[];
  projects: string[];
  villages: string[];
  /** Four-arm statistics (midline only): T-1, T-2, Control-T1, Control-T2 */
  arms?: ArmStat[];
  /** Provenance of the round's data (midline only) */
  source?: {
    system: string; file: string; study: string; rawAnswersFrom: string;
    surveyYear: number; usdPerInr: number;
    benchmark: { name: string; inrForSix: number; usdForSix: number; basis: string };
    households: number; analysisSample: number; panelHouseholds: number;
    incomeIncomplete: number; negativeIncome: number;
    qualityStatus: Record<string, number>;
    join: { byId: number; byFingerprint: number; ambiguous: number; unmatched: number; heuristaOnly: number };
    rulesSince: string;
  };
}

export interface ArmStat {
  arm: string;
  count: number;
  panel: number;
  meanNetIncomeInr: number;
  medianNetIncomeInr: number;
  aboveLibPct: number | null;
}

export interface FilterState {
  districts: string[];
  blocks: string[];
  villages: string[];
  projectGroups: string[];
  genders: string[];
  castes: string[];
  farmSizes: string[];
  projects: string[];
}

export interface Insight {
  type: "anomaly" | "trend" | "comparison" | "highlight";
  icon: string;
  title: string;
  body: string;
  severity: "info" | "warning" | "success";
}
