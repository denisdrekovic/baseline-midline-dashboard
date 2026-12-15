import type {
  AnnualLock,
  AnnualLockComputed,
  AnnualLockInputs,
  BenchmarkAnchor,
  BenchmarkAnchorsFile,
} from "@/lib/data/lib-program-types";

export function inflateLib(
  anchorLibUsd: number,
  anchorLibInr: number,
  anchorCpi: number,
  refreshCpi: number,
): { usd: number; inr: number } {
  const factor = refreshCpi / anchorCpi;
  return {
    usd: anchorLibUsd * factor,
    inr: anchorLibInr * factor,
  };
}

/** Calendar year of the study an anchor records (from its YYYY-MM studyDate) */
export function anchorStudyYear(anchor: BenchmarkAnchor): number {
  return Number(anchor.studyDate.slice(0, 4));
}

/** An anchor with no CPI recorded can state its own year's LIB but cannot be inflated. */
export function anchorHasCpi(anchor: BenchmarkAnchor): boolean {
  return Number.isFinite(anchor.anchorCpi) && anchor.anchorCpi > 0;
}

/** Whether a lock for this year can be computed from this anchor. */
export function canLockYear(anchor: BenchmarkAnchor, lockedYear: number): boolean {
  return lockedYear === anchorStudyYear(anchor) || anchorHasCpi(anchor);
}

export function computeAnnualLock(
  anchor: BenchmarkAnchor,
  inputs: AnnualLockInputs,
): AnnualLockComputed {
  // A lock in the study's own year is the study's own figure; later years inflate by CPI.
  const { usd, inr } =
    inputs.lockedYear === anchorStudyYear(anchor) || !anchorHasCpi(anchor)
      ? { usd: anchor.anchorLibUsd, inr: anchor.anchorLibInr }
      : inflateLib(anchor.anchorLibUsd, anchor.anchorLibInr, anchor.anchorCpi, inputs.referenceCpi);

  const { t1Full, t2Full } = inputs.programPopulations;
  const { t1Survey, t2Survey } = inputs.cohortPercentsAboveLib;

  const t1Above = t1Full * t1Survey;
  const t2Above = t2Full * t2Survey;
  const programTotalPopulation = t1Full + t2Full;
  const programTotalAboveLib = t1Above + t2Above;
  const programWeightedPercentAboveLib =
    programTotalPopulation > 0 ? programTotalAboveLib / programTotalPopulation : 0;

  return {
    computedLibUsd: usd,
    computedLibInr: inr,
    cohortHeadcountsAboveLib: {
      control: 0,
      t1Survey: t1Above,
      t2Survey: t2Above,
    },
    programWeightedPercentAboveLib,
    programTotalAboveLib,
    programTotalPopulation,
  };
}

export function buildAnnualLock(
  anchor: BenchmarkAnchor,
  inputs: AnnualLockInputs,
  lockedBy?: string,
): AnnualLock {
  const computed = computeAnnualLock(anchor, inputs);
  return {
    ...inputs,
    ...computed,
    anchorId: anchor.id,
    lockedAt: new Date().toISOString(),
    lockedBy,
  };
}

export function getCurrentAnchor(file: BenchmarkAnchorsFile): BenchmarkAnchor {
  const current = file.anchors.find((a) => a.id === file.currentAnchorId);
  if (!current) {
    throw new Error(
      `Current anchor id "${file.currentAnchorId}" not found in benchmark-anchors.json`,
    );
  }
  return current;
}

export function getAnchorById(
  file: BenchmarkAnchorsFile,
  id: string,
): BenchmarkAnchor | undefined {
  return file.anchors.find((a) => a.id === id);
}

/** The latest study on or before the locked year; the earliest study for years before any study. */
export function selectAnchorForYear(file: BenchmarkAnchorsFile, lockedYear: number): BenchmarkAnchor {
  const byYear = [...file.anchors].sort((a, b) => anchorStudyYear(a) - anchorStudyYear(b));
  const onOrBefore = byYear.filter((a) => anchorStudyYear(a) <= lockedYear);
  const chosen = onOrBefore[onOrBefore.length - 1] ?? byYear[0];
  if (!chosen) throw new Error("benchmark-anchors.json holds no anchors");
  return chosen;
}
