import type { ZoneId } from "../tariff/types";

/**
 * Jakość danych:
 *  - measured: pomiar (licznik, eBOK, czujnik),
 *  - manual: wpisane przez użytkownika,
 *  - estimated: oszacowane (np. podział odczytu między strefy),
 *  - interpolated: uzupełniona luka.
 */
export type Quality = "measured" | "manual" | "estimated" | "interpolated";

/** Energia w przedziale czasu [start, end). Wspólny format wszystkich źródeł. */
export interface IntervalReading {
  start: Date;
  end: Date;
  /** Energia pobrana z sieci, kWh. */
  importKWh: number;
  /** Energia oddana do sieci (prosument), kWh. */
  exportKWh?: number;
  /** Identyfikator źródła, np. "csv:eksport-2026-11.csv", "manual", "shelly:3em". */
  source: string;
  quality: Quality;
}

/** Energia przypisana do strefy taryfowej, gotowa do wyceny. */
export interface ZonedEnergy {
  start: Date;
  end: Date;
  zone: ZoneId;
  importKWh: number;
  exportKWh: number;
  quality: Quality;
}
