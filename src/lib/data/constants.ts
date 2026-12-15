import type { ProjectGroup } from "./types";

/** Project group labels & colors — the primary segmentation dimension */
export const PROJECT_LABELS: Record<ProjectGroup, string> = {
  "T-1": "Treatment 1 (Legacy Farmers)",
  "T-2": "Treatment 2 (New Intake)",
  "Control": "Non-Program (Supply Shed)",
};

export const PROJECT_SHORT: Record<ProjectGroup, string> = {
  "T-1": "T-1",
  "T-2": "T-2",
  "Control": "Non-Prog",
};

export const CROP_COLORS: Record<string, string> = {
  mint: "#00CCCC",
  rice: "#FFB703",
  potato: "#6F42C1",
  wheat: "#FB8500",
  mustard: "#219EBC",
};

export const CROP_NAMES: Record<string, string> = {
  mint: "Mint",
  rice: "Rice",
  potato: "Potato",
  wheat: "Wheat",
  mustard: "Mustard",
};

export const CROPS = ["mint", "rice", "potato", "wheat", "mustard"] as const;

/** The eight women's influence items N7 to N14, asked in both rounds in this order
 *  (2026 codebook: the score women_empowerment is T1 to T8 in both years). */
export const WOMEN_EMPOWERMENT_QUESTIONS = [
  "Crops: grow & sell",
  "Crop income use",
  "Household finances",
  "Children's education",
  "Family healthcare",
  "Community meetings",
  "Buying/selling assets",
  "Economic freedom",
];

/** The same items for narrow axes, in the same order. */
export const WOMEN_EMPOWERMENT_QUESTIONS_SHORT = [
  "Crops",
  "Crop income",
  "Finances",
  "Education",
  "Healthcare",
  "Community",
  "Assets",
  "Econ. freedom",
];

/** Questionnaire codes of womenQ1 … womenQ8. */
export const WOMEN_QUESTION_CODES = ["N7", "N8", "N9", "N10", "N11", "N12", "N13", "N14"];

/** Items compared between rounds, N10 to N13 (1-based womenQ indices), on the analyst's instruction.
 *  N8, N9 and N14 were reworded to the first person in 2026; N7 kept its wording but is omitted too. */
export const WOMEN_QUESTIONS_UNCHANGED = [4, 5, 6, 7] as const;

/** Items reworded to the first person in 2026 (N8, N9 and N14; 1-based womenQ indices). */
export const WOMEN_QUESTIONS_REWORDED = [2, 3, 8] as const;

export function womenQuestionLabels(_round: string): string[] {
  return WOMEN_EMPOWERMENT_QUESTIONS;
}

export const MAP_CENTER: [number, number] = [26.943, 81.396];
export const MAP_ZOOM = 10;
export const TILE_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
export const TILE_ATTRIBUTION =
  '&copy; Esri, Maxar, Earthstar Geographics';

// Dark tile (Esri Dark Gray Canvas; the CARTO basemaps now require an API key)
export const TILE_URL_DARK =
  "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}";
export const TILE_ATTRIBUTION_DARK =
  '&copy; Esri, HERE, Garmin, &copy; OpenStreetMap contributors';

// Administrative / light tile (Esri Light Gray Canvas: clean, shows labels and boundaries)
export const TILE_URL_ADMIN =
  "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}";
export const TILE_ATTRIBUTION_ADMIN =
  '&copy; Esri, HERE, Garmin, &copy; OpenStreetMap contributors';

export const GENDER_COLORS = {
  Male: "#007BFF",
  Female: "#8ECAE6",
} as const;

/** World Bank poverty line thresholds (per-capita, annual USD) */
export const WB_EXTREME_POVERTY_PC = 785;   // $2.15/day
export const WB_MODERATE_POVERTY_PC = 1332;  // $3.65/day

/** Consistent LIB status colors used site-wide */
export const LIB_COLORS = {
  above: "#FFB703",
  below: "#17A2B8",
} as const;

/** Consistent income source colors used site-wide */
export const INCOME_SOURCE_COLORS = {
  crops: "#00CCCC",
  offFarm: "#007BFF",
  livestock: "#FFB703",
} as const;

/** Semantic waterfall / financial chart colors */
export const WATERFALL_COLORS = {
  increase: "#00CCCC",  // Teal — money coming in
  decrease: "#FB8500",  // Orange — money going out
  subtotal: "#17A2B8",  // Teal — intermediate totals
  total: "var(--text-primary)",  // Theme-adaptive — near-white in dark, near-black in light
} as const;

/** Brand-aligned positive/negative indicator colors */
export const INDICATOR_COLORS = {
  positive: "#00CCCC",
  negative: "#FB8500",
  neutral: "#17A2B8",
} as const;

/** Project group colors (T-1 / T-2 / Control) */
export const PROJECT_COLORS = {
  "T-1": "#007BFF",
  "T-2": "#6F42C1",
  Control: "#FFB703",
} as const;

/** Ordered palette for ad-hoc charts needing N colors */
export const CHART_PALETTE = [
  "#007BFF", "#6F42C1", "#00CCCC", "#FFB703", "#FB8500",
  "#0DCAF0", "#219EBC", "#17A2B8", "#8ECAE6", "#FF6B6B",
] as const;

export const CHART_THEME = {
  gridStroke: "var(--card-border)",
  axisStroke: "var(--card-border-hover)",
  tickFill: "var(--text-tertiary)",
  tooltipBg: "var(--color-surface-1)",
  tooltipBorder: "var(--card-border)",
  fontSize: 12,
};
