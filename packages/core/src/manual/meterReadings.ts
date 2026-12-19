import type { ZonedEnergy } from "../data/types";
import type { ZoneId } from "../tariff/types";

/**
 * Odczyt licznika wpisany ręcznie (lub z OCR zdjęcia): stany narastające
 * w kWh dla każdej strefy. Licznik wielostrefowy pokazuje osobne rejestry,
 * np. 1.8.1 / 1.8.2 / 1.8.3 – aplikacja mapuje je na strefy (patrz ZoneDef).
 */
export interface MeterReading {
  at: Date;
  /** Stan rejestru poboru dla każdej strefy, kWh. */
  importRegisters: Record<ZoneId, number>;
  /** Stan rejestru oddania dla każdej strefy (prosument), kWh. */
  exportRegisters?: Record<ZoneId, number>;
  /** Wymiana licznika między poprzednim a tym odczytem – stany zaczynają się od nowa. */
  meterReplaced?: boolean;
  note?: string;
}

export interface MeterReadingIssue {
  index: number;
  zone?: ZoneId;
  severity: "error" | "warning";
  code: "not_sorted" | "duplicate_time" | "missing_zone" | "negative" | "register_decreased" | "suspicious_jump";
  message: string;
}

export interface MeterValidationOptions {
  /** Ostrzegaj, gdy średnie dobowe zużycie w okresie przekracza medianę tyle razy. Domyślnie 3. */
  jumpFactor?: number;
  /** Nazwy stref do komunikatów (np. "Szczyt przedpołudniowy"); domyślnie identyfikatory. */
  zoneNames?: Record<ZoneId, string>;
}

const DAY = 86_400_000;

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/** Sprawdza serię odczytów przed obliczeniami. Błędy blokują obliczenia, ostrzeżenia nie. */
export function validateMeterReadings(
  readings: MeterReading[],
  zones: ZoneId[],
  options: MeterValidationOptions = {},
): MeterReadingIssue[] {
  const issues: MeterReadingIssue[] = [];
  const jumpFactor = options.jumpFactor ?? 3;
  const name = (zone: ZoneId) => options.zoneNames?.[zone] ?? zone;

  readings.forEach((r, i) => {
    for (const zone of zones) {
      const value = r.importRegisters[zone];
      if (value === undefined || !Number.isFinite(value)) {
        issues.push({ index: i, zone, severity: "error", code: "missing_zone", message: `Brak stanu licznika dla strefy „${name(zone)}”` });
      } else if (value < 0) {
        issues.push({ index: i, zone, severity: "error", code: "negative", message: "Stan licznika nie może być ujemny" });
      }
    }
    if (i === 0) return;
    const prev = readings[i - 1]!;
    if (r.at.getTime() < prev.at.getTime()) {
      issues.push({ index: i, severity: "error", code: "not_sorted", message: "Odczyty muszą być w kolejności dat" });
    } else if (r.at.getTime() === prev.at.getTime()) {
      issues.push({ index: i, severity: "error", code: "duplicate_time", message: "Dwa odczyty z tą samą datą" });
    }
    if (r.meterReplaced) return;
    for (const zone of zones) {
      const a = prev.importRegisters[zone];
      const b = r.importRegisters[zone];
      if (a !== undefined && b !== undefined && b < a) {
        issues.push({
          index: i,
          zone,
          severity: "error",
          code: "register_decreased",
          message: `Stan strefy „${name(zone)}” zmalał (${a} → ${b}). Pomyłka przy wpisywaniu albo wymiana licznika?`,
        });
      }
    }
  });

  // Podejrzane skoki: średnie dobowe zużycie okresu względem mediany wszystkich okresów.
  if (!issues.some((x) => x.severity === "error")) {
    const rates: { index: number; rate: number }[] = [];
    for (let i = 1; i < readings.length; i++) {
      const prev = readings[i - 1]!;
      const cur = readings[i]!;
      if (cur.meterReplaced) continue;
      const days = (cur.at.getTime() - prev.at.getTime()) / DAY;
      const kwh = zones.reduce((s, z) => s + (cur.importRegisters[z]! - prev.importRegisters[z]!), 0);
      if (days > 0) rates.push({ index: i, rate: kwh / days });
    }
    if (rates.length >= 3) {
      const m = median(rates.map((r) => r.rate));
      for (const r of rates) {
        if (m > 0 && r.rate > m * jumpFactor) {
          issues.push({
            index: r.index,
            severity: "warning",
            code: "suspicious_jump",
            message: `Zużycie ${r.rate.toFixed(1)} kWh/dobę to ponad ${jumpFactor}× więcej niż zwykle (${m.toFixed(1)} kWh/dobę). Sprawdź odczyt.`,
          });
        }
      }
    }
  }
  return issues;
}

/**
 * Zamienia kolejne odczyty licznika na energię w strefach (różnice stanów).
 * Okresy z wymianą licznika są pomijane, bo nie znamy stanu końcowego starego licznika.
 */
export function meterReadingsToZonedEnergy(readings: MeterReading[], zones: ZoneId[]): ZonedEnergy[] {
  const errors = validateMeterReadings(readings, zones).filter((i) => i.severity === "error");
  if (errors.length) throw new Error(`Nieprawidłowe odczyty: ${errors.map((e) => e.message).join("; ")}`);

  const out: ZonedEnergy[] = [];
  for (let i = 1; i < readings.length; i++) {
    const prev = readings[i - 1]!;
    const cur = readings[i]!;
    if (cur.meterReplaced) continue;
    for (const zone of zones) {
      const exportPrev = prev.exportRegisters?.[zone];
      const exportCur = cur.exportRegisters?.[zone];
      out.push({
        start: prev.at,
        end: cur.at,
        zone,
        importKWh: cur.importRegisters[zone]! - prev.importRegisters[zone]!,
        exportKWh: exportPrev !== undefined && exportCur !== undefined ? Math.max(0, exportCur - exportPrev) : 0,
        quality: "manual",
      });
    }
  }
  return out;
}
