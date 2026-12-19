import {
  calculateCost,
  classifyReadings,
  clipZonedEnergy,
  meterReadingsToZonedEnergy,
  toLocal,
  zoneAt,
  versionAt,
  type Contract,
  type CostBreakdown,
  type IntervalReading,
  type MeterReading,
  type ZonedEnergy,
} from "@energy-analyzer/core";

export type EnergySource = "interval" | "meter" | "none";

export interface PeriodAnalysis {
  source: EnergySource;
  cost?: CostBreakdown;
  /** Średni pobór w każdej godzinie doby (tylko dla danych pomiarowych). */
  hourlyProfile?: HourlyProfile;
}

export interface HourlyProfile {
  /** kWh średnio w danej godzinie lokalnej 0–23. */
  avgKWh: number[];
  /** Strefa danej godziny w typowym dniu roboczym okresu. */
  zones: string[];
}

/**
 * Wybiera dane dla okresu: dane pomiarowe (z pliku, licznika zdalnego odczytu)
 * mają pierwszeństwo przed ręcznymi odczytami licznika, żeby nie liczyć energii dwa razy.
 */
export function analyzePeriod(
  contract: Contract,
  intervals: IntervalReading[],
  meterReadings: MeterReading[],
  zoneIds: string[],
  start?: Date,
  end?: Date,
): PeriodAnalysis {
  if (intervals.length > 0) {
    const zoned = classifyReadings(intervals, contract.distribution);
    const period = start && end ? clampToData(intervals, start, end) : {};
    return {
      source: "interval",
      cost: calculateCost(zoned, contract, period),
      hourlyProfile: hourlyProfile(intervals, contract),
    };
  }

  if (meterReadings.length >= 2) {
    let energy: ZonedEnergy[] = meterReadingsToZonedEnergy(meterReadings, zoneIds);
    if (start && end) energy = clipZonedEnergy(energy, start, end);
    if (energy.length === 0) return { source: "none" };
    return { source: "meter", cost: calculateCost(energy, contract) };
  }

  return { source: "none" };
}

/**
 * Opłaty stałe naliczamy za okres, który faktycznie pokrywają dane:
 * w bieżącym miesiącu nie doliczamy opłat za dni, które jeszcze nie minęły.
 */
function clampToData(readings: IntervalReading[], start: Date, end: Date) {
  const first = Math.min(...readings.map((r) => r.start.getTime()));
  const last = Math.max(...readings.map((r) => r.end.getTime()));
  return { periodStart: new Date(Math.max(first, start.getTime())), periodEnd: new Date(Math.min(last, end.getTime())) };
}

export function hourlyProfile(readings: IntervalReading[], contract: Contract): HourlyProfile {
  const sums = new Array<number>(24).fill(0);
  const days = new Set<string>();
  for (const r of readings) {
    const local = toLocal(r.start);
    sums[local.hour]! += r.importKWh;
    days.add(local.dateKey);
  }
  const n = Math.max(1, days.size);

  // Strefy godzin w pierwszym dniu roboczym z danymi (w G13 zależą od sezonu).
  const reference = readings.find((r) => {
    const l = toLocal(r.start);
    return l.weekday >= 1 && l.weekday <= 5;
  }) ?? readings[0];
  const zones = new Array<string>(24).fill("");
  if (reference) {
    const version = versionAt(contract.distribution.versions, reference.start);
    const midnight = reference.start.getTime() - toLocal(reference.start).minuteOfDay * 60_000;
    for (let h = 0; h < 24; h++) zones[h] = version ? zoneAt(version.schedule, midnight + h * 3_600_000) : "";
  }
  return { avgKWh: sums.map((s) => s / n), zones };
}
