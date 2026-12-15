import { getRoundDef } from "@/lib/data/round-config";

/* ── Display-currency registry ──
 * All money in the data files is USD. The dashboard shows it in the display
 * currency (INR by default) at the exchange rate of the round the value
 * belongs to. SettingsProvider and DataProvider write these two values during
 * render so that every formatter below sees them before any consumer renders;
 * the layout remounts the page content when the currency changes. */

export type DisplayCurrency = "INR" | "USD";

const FALLBACK_USD_PER_INR = 0.012;

let displayCurrency: DisplayCurrency = "INR";
let activeMoneyRound = "baseline";

export function setDisplayCurrency(currency: DisplayCurrency): void {
  displayCurrency = currency;
}

export function getDisplayCurrency(): DisplayCurrency {
  return displayCurrency;
}

export function setActiveMoneyRound(roundId: string): void {
  activeMoneyRound = roundId;
}

export function getActiveMoneyRound(): string {
  return activeMoneyRound;
}

/** "₹" or "$" for the display currency */
export function moneySymbol(): string {
  return displayCurrency === "INR" ? "₹" : "$";
}

/** "INR" or "USD", for axis labels and table headers */
export function moneyCode(): string {
  return displayCurrency;
}

function usdPerInr(roundId?: string): number {
  return getRoundDef(roundId ?? activeMoneyRound)?.usdPerInr ?? FALLBACK_USD_PER_INR;
}

/** Convert a USD amount into the display currency at the given round's rate (default: active round). */
export function toDisplayMoney(valueUsd: number, roundId?: string): number {
  if (displayCurrency === "USD") return valueUsd;
  return valueUsd / usdPerInr(roundId);
}

/** Midline minus baseline in the display currency, each side converted at its own round's rate. */
export function moneyDiff(baselineUsd: number, midlineUsd: number): number {
  return toDisplayMoney(midlineUsd, "midline") - toDisplayMoney(baselineUsd, "baseline");
}

/** Percent change between rounds, measured in the display currency. */
export function moneyPctChange(baselineUsd: number, midlineUsd: number): number {
  const b = toDisplayMoney(baselineUsd, "baseline");
  const m = toDisplayMoney(midlineUsd, "midline");
  return b !== 0 ? ((m - b) / Math.abs(b)) * 100 : 0;
}

function fractionDigits(abs: number, decimals?: number): number {
  if (displayCurrency === "INR") {
    if (abs >= 100) return 0;
    return Number.isInteger(abs) ? 0 : decimals ?? 2;
  }
  return decimals ?? 0;
}

/** Format a value that is already in the display currency (a converted amount or a moneyDiff). */
export function formatDisplayMoney(value: number | null | undefined, decimals?: number): string {
  if (value == null || !isFinite(value)) return "N/A";
  const abs = Math.abs(value);
  const digits = fractionDigits(abs, decimals);
  const num = new Intl.NumberFormat("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(abs);
  return `${value < 0 ? "-" : ""}${moneySymbol()}${num}`;
}

/** Compact form for chart ticks, e.g. "$4.9k", "₹434k", "₹1.2M". Value already in the display currency. */
export function formatDisplayMoneyCompact(value: number): string {
  if (!isFinite(value)) return "N/A";
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  const sym = moneySymbol();
  if (abs >= 1_000_000) return `${sign}${sym}${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 10_000) return `${sign}${sym}${(abs / 1000).toFixed(0)}k`;
  if (abs >= 1_000) return `${sign}${sym}${(abs / 1000).toFixed(1)}k`;
  return `${sign}${sym}${Math.round(abs)}`;
}

/** Label for an income bin defined in USD, e.g. "< ₹4.2k", "₹4.2k-₹17k", "₹167k+". */
export function formatMoneyRange(minUsd: number, maxUsd: number, roundId?: string): string {
  if (!isFinite(minUsd)) return `< ${formatMoneyCompact(maxUsd, roundId)}`;
  if (!isFinite(maxUsd)) return `${formatMoneyCompact(minUsd, roundId)}+`;
  return `${formatMoneyCompact(minUsd, roundId)}-${formatMoneyCompact(maxUsd, roundId)}`;
}

/** Label for a bin whose edges are already in the display currency (mixed-round bins). */
export function formatDisplayMoneyRange(min: number, max: number): string {
  if (!isFinite(min)) return `< ${formatDisplayMoneyCompact(max)}`;
  if (!isFinite(max)) return `${formatDisplayMoneyCompact(min)}+`;
  return `${formatDisplayMoneyCompact(min)}-${formatDisplayMoneyCompact(max)}`;
}

/** For a figure the data stores in rupees (midline mint prices): show it as is, or in USD at the round's rate. */
export function formatMoneyFromInr(valueInr: number | null | undefined, roundId?: string, decimals?: number): string {
  if (valueInr == null || !isFinite(valueInr)) return "N/A";
  const value = displayCurrency === "INR" ? valueInr : valueInr * usdPerInr(roundId);
  return formatDisplayMoney(value, decimals);
}

/** For figures stored in both currencies (annual locks, anchors): show the stored figure for the display currency. */
export function formatMoneyFromPair(usd: number, inr: number): string {
  return formatDisplayMoney(displayCurrency === "INR" ? inr : usd);
}

/** Format a USD amount in the display currency at the given round's rate (default: active round). */
export function formatMoney(valueUsd: number | null | undefined, roundId?: string, decimals?: number): string {
  if (valueUsd == null || !isFinite(valueUsd)) return "N/A";
  return formatDisplayMoney(toDisplayMoney(valueUsd, roundId), decimals);
}

/** Compact form of formatMoney, for chart ticks on single-round charts. */
export function formatMoneyCompact(valueUsd: number, roundId?: string): string {
  return formatDisplayMoneyCompact(toDisplayMoney(valueUsd, roundId));
}

/** Historical name kept for the many single-round call sites: display currency at the active round's rate. */
export function formatUSD(value: number | null | undefined): string {
  return formatMoney(value);
}

/* ── Living income benchmark ──
 * Rupee figures come straight from the round's libInr (the number the study
 * states) rather than from converting libUsd. */

/** Six-person-household benchmark of a round, in the display currency. */
export function libBenchmarkDisplay(roundId: string): number | null {
  const def = getRoundDef(roundId);
  if (!def) return null;
  return displayCurrency === "INR" ? def.libInr : def.libUsd;
}

/** Per-capita benchmark of a round, in the display currency. */
export function libPerCapitaDisplay(roundId: string): number | null {
  const def = getRoundDef(roundId);
  if (!def) return null;
  return displayCurrency === "INR" ? def.libInr / 6 : def.libPerCapitaUsd;
}

export function formatLibBenchmark(roundId: string): string {
  return formatDisplayMoney(libBenchmarkDisplay(roundId));
}

export function formatLibPerCapita(roundId: string): string {
  return formatDisplayMoney(libPerCapitaDisplay(roundId));
}

export function formatNumber(value: number | null | undefined, decimals = 0): string {
  if (value == null) return "N/A";
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatPercent(value: number | null | undefined, decimals = 1): string {
  if (value == null) return "N/A";
  return `${value.toFixed(decimals)}%`;
}

export function formatCompact(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (Math.abs(value) >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toFixed(0);
}
