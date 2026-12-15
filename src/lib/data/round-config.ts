/**
 * Round Configuration — Single Source of Truth
 *
 * Each survey round (baseline, midline, endline) is defined here.
 * To add a new round: add an entry to ROUNDS[] and place data files
 * in src/data/rounds/<id>/.
 */

export interface RoundDef {
  /** Unique identifier used in URLs, state, and data paths */
  id: string;
  /** Human-readable label (e.g. "Baseline") */
  label: string;
  /** Short label for charts (e.g. "B") */
  shortLabel: string;
  /** Brand color for this timepoint in charts */
  color: string;
  /** Relative path inside src/data/ */
  dataDir: string;
  /** Whether this round's data is available */
  available: boolean;
  /** Calendar year the round's income data describes (the LIB calculator anchors here) */
  surveyYear: number;
  /** Living income benchmark for a six-person household (USD/yr) the round's above-LIB flags were computed against; each household is read against libUsd / 6 x its size */
  libUsd: number;
  /** The same benchmark in rupees, as the study states it */
  libInr: number;
  /** The same benchmark per person, as the map legend and income waterfall quote it */
  libPerCapitaUsd: number;
  /** USD per INR the round's money fields were converted at; rupees = USD / usdPerInr */
  usdPerInr: number;
  /** Where the benchmark comes from */
  libSource: string;
  /** Where the round's records come from */
  source: string;
  /** True while the round's benchmark is a provisional figure (none since 15 December 2026, when the LIB study figure replaced the provisional USD 5,996) */
  libProvisional?: boolean;
}

export type RoundId = "baseline" | "midline" | "endline";

export const ROUNDS: RoundDef[] = [
  {
    id: "baseline",
    label: "Baseline",
    shortLabel: "B",
    color: "#007BFF",
    dataDir: "rounds/baseline",
    available: true,
    surveyYear: 2024,
    libUsd: 5439,
    libInr: 453250,
    libPerCapitaUsd: 906.5,
    usdPerInr: 0.012,
    libSource: "Living income benchmark of the 2024 baseline report (USD 5,439 for six, the October 2022 Anker figure at 2024 prices), scaled by household size",
    source: "2024 baseline survey (Datadashboarddata), 2,579 households",
  },
  {
    id: "midline",
    label: "Midline",
    shortLabel: "M",
    color: "#00A17D",
    dataDir: "rounds/midline",
    available: true,
    surveyYear: 2026,
    libUsd: 4538.79,
    libInr: 433504,
    libPerCapitaUsd: 756.46,
    usdPerInr: 0.01047,
    libSource: "LIB study 2026 (I4DI, 28 October 2026): INR 433,504 for four adults and two children at October 2026 prices, scaled by household size",
    source: "I4DI final midline household file of 2 December 2026 (Midline_Household_Data_Final_2026-12-02), 2,158 households; coordinates and raw answers from the Heurista export of 1 December 2026",
  },
  // Uncomment when endline data arrives:
  // {
  //   id: "endline",
  //   label: "Endline",
  //   shortLabel: "E",
  //   color: "#FFB703",
  //   dataDir: "rounds/endline",
  //   available: false,
  //   surveyYear: 2028,
  //   libUsd: 0,
  //   libPerCapitaUsd: 0,
  //   source: "",
  // },
];

/** Helper: get a round definition by id */
export function getRoundDef(id: string): RoundDef | undefined {
  return ROUNDS.find((r) => r.id === id);
}

/** All round IDs that are currently available */
export function availableRoundIds(): string[] {
  return ROUNDS.filter((r) => r.available).map((r) => r.id);
}
