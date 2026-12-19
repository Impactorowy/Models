import type { IntervalReading } from "./types";

export interface Gap {
  start: Date;
  end: Date;
}

export interface SeriesIssue {
  kind: "duplicate" | "overlap" | "invalid";
  reading: IntervalReading;
  message: string;
}

const QUALITY_RANK = { measured: 3, manual: 2, estimated: 1, interpolated: 0 } as const;

/**
 * Sortuje odczyty, usuwa duplikaty i nakładające się przedziały.
 * Przy konflikcie zostaje odczyt lepszej jakości (przy równej: wcześniejszy na liście).
 */
export function normalizeSeries(readings: IntervalReading[]): { readings: IntervalReading[]; issues: SeriesIssue[] } {
  const issues: SeriesIssue[] = [];
  const valid = readings.filter((r) => {
    const ok =
      r.end.getTime() > r.start.getTime() &&
      Number.isFinite(r.importKWh) &&
      r.importKWh >= 0 &&
      (r.exportKWh === undefined || (Number.isFinite(r.exportKWh) && r.exportKWh >= 0));
    if (!ok) issues.push({ kind: "invalid", reading: r, message: "nieprawidłowy przedział lub ujemna energia" });
    return ok;
  });

  const ordered = valid
    .map((r, i) => ({ r, i }))
    .sort(
      (a, b) =>
        a.r.start.getTime() - b.r.start.getTime() ||
        QUALITY_RANK[b.r.quality] - QUALITY_RANK[a.r.quality] ||
        a.i - b.i,
    );

  const out: IntervalReading[] = [];
  for (const { r } of ordered) {
    const last = out[out.length - 1];
    if (last && r.start.getTime() < last.end.getTime()) {
      // Przy tym samym starcie sortowanie stawia lepszą jakość pierwszą;
      // przy częściowym nakładaniu zostaje wcześniejszy odczyt.
      const duplicate = r.start.getTime() === last.start.getTime() && r.end.getTime() === last.end.getTime();
      issues.push({
        kind: duplicate ? "duplicate" : "overlap",
        reading: r,
        message: duplicate ? "zduplikowany przedział – pominięto" : "przedział nachodzi na poprzedni – pominięto",
      });
      continue;
    }
    out.push(r);
  }
  return { readings: out, issues };
}

/** Luki między kolejnymi (posortowanymi) odczytami. */
export function findGaps(sorted: IntervalReading[]): Gap[] {
  const gaps: Gap[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const prevEnd = sorted[i - 1]!.end.getTime();
    const start = sorted[i]!.start.getTime();
    if (start > prevEnd) gaps.push({ start: new Date(prevEnd), end: new Date(start) });
  }
  return gaps;
}

export function totalImport(readings: { importKWh: number }[]): number {
  return readings.reduce((sum, r) => sum + r.importKWh, 0);
}

/** Najdłuższy przedział w serii w minutach (informuje o rozdzielczości danych). */
export function maxIntervalMinutes(readings: IntervalReading[]): number {
  return readings.reduce((m, r) => Math.max(m, (r.end.getTime() - r.start.getTime()) / 60_000), 0);
}
