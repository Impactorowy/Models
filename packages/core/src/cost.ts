import type { ZonedEnergy } from "./data/types";
import { versionAt, versionForDateKey } from "./tariff/versions";
import type { Contract, ZoneId } from "./tariff/types";
import { addDaysToKey, daysInMonth, localDayBounds, parseDateKey, toLocal } from "./time";

export interface ZoneCost {
  zone: ZoneId;
  zoneName: string;
  importKWh: number;
  /** Koszt energii (sprzedawca), netto. */
  energyNet: number;
  /** Składnik zmienny dystrybucji i opłaty za kWh, netto. */
  distributionNet: number;
  net: number;
}

export interface CostBreakdown {
  periodStart: Date;
  periodEnd: Date;
  byZone: ZoneCost[];
  /** Opłaty stałe naliczone proporcjonalnie do długości okresu, netto. */
  fixedFees: Record<string, number>;
  totalImportKWh: number;
  totalExportKWh: number;
  variableNet: number;
  fixedNet: number;
  net: number;
  vat: number;
  gross: number;
  /** Średnia cena brutto za kWh (z opłatami stałymi). */
  averageGrossPerKWh: number;
  /** Udział energii oszacowanej (np. podział odczytu zgrubnego między strefy), 0–1. */
  estimatedShare: number;
  warnings: string[];
}

export interface CostOptions {
  /** Okres do naliczenia opłat stałych; domyślnie od pierwszego do ostatniego odczytu. */
  periodStart?: Date;
  periodEnd?: Date;
}

const round2 = (x: number) => Math.round(x * 100) / 100;

const STATUS_LABELS: Record<string, string> = {
  example: "wartości przykładowe",
  unverified: "niezweryfikowane",
  user: "wpisane przez użytkownika",
};

/**
 * Wycenia energię według umowy. Nie obejmuje rozliczenia prosumenckiego
 * (energia oddana jest tylko sumowana).
 */
export function calculateCost(energy: ZonedEnergy[], contract: Contract, options: CostOptions = {}): CostBreakdown {
  const { distribution, priceList } = contract;
  const warnings: string[] = [];
  // Stawki wpisane przez użytkownika (np. z jego faktury) nie wymagają ostrzeżenia.
  if (distribution.status !== "verified" && distribution.status !== "user") {
    warnings.push(`Stawki dystrybucyjne „${distribution.name}”: ${STATUS_LABELS[distribution.status] ?? distribution.status}.`);
  }
  if (priceList.status !== "verified" && priceList.status !== "user") {
    warnings.push(`Ceny energii „${priceList.name}”: ${STATUS_LABELS[priceList.status] ?? priceList.status}.`);
  }

  const zones = new Map<ZoneId, ZoneCost>();
  let totalImport = 0;
  let totalExport = 0;
  let estimated = 0;

  for (const e of energy) {
    const dv = versionAt(distribution.versions, e.start);
    const pv = versionAt(priceList.versions, e.start);
    if (!dv) throw new Error(`Brak wersji taryfy dystrybucyjnej na ${e.start.toISOString()}`);
    if (!pv) throw new Error(`Brak wersji cennika na ${e.start.toISOString()}`);

    const variable = dv.variableRates[e.zone];
    const energyRate = pv.energyRates[e.zone];
    if (variable === undefined) throw new Error(`Taryfa nie ma stawki dystrybucyjnej dla strefy "${e.zone}"`);
    if (energyRate === undefined) throw new Error(`Cennik nie ma ceny energii dla strefy "${e.zone}"`);
    const perKWhFees = Object.values(dv.perKWhFees).reduce((a, b) => a + b, 0);

    let zc = zones.get(e.zone);
    if (!zc) {
      const name = dv.schedule.zones.find((z) => z.id === e.zone)?.name ?? e.zone;
      zc = { zone: e.zone, zoneName: name, importKWh: 0, energyNet: 0, distributionNet: 0, net: 0 };
      zones.set(e.zone, zc);
    }
    zc.importKWh += e.importKWh;
    zc.energyNet += e.importKWh * energyRate;
    zc.distributionNet += e.importKWh * (variable + perKWhFees);

    totalImport += e.importKWh;
    totalExport += e.exportKWh;
    if (e.quality === "estimated" || e.quality === "interpolated") estimated += e.importKWh;
  }

  const starts = energy.map((e) => e.start.getTime());
  const ends = energy.map((e) => e.end.getTime());
  const periodStart = options.periodStart ?? new Date(starts.length ? Math.min(...starts) : 0);
  const periodEnd = options.periodEnd ?? new Date(ends.length ? Math.max(...ends) : 0);

  // Opłaty stałe: każda doba lokalna to 1/(dni w miesiącu) opłaty miesięcznej,
  // liczona proporcjonalnie do części doby objętej okresem.
  const fixedFees: Record<string, number> = {};
  if (periodEnd > periodStart) {
    let key = toLocal(periodStart).dateKey;
    const lastKey = toLocal(new Date(periodEnd.getTime() - 1)).dateKey;
    while (key <= lastKey) {
      const [dayStart, dayEnd] = localDayBounds(key);
      const overlap =
        Math.min(dayEnd.getTime(), periodEnd.getTime()) - Math.max(dayStart.getTime(), periodStart.getTime());
      if (overlap > 0) {
        const [y, m] = parseDateKey(key);
        const factor = overlap / (dayEnd.getTime() - dayStart.getTime()) / daysInMonth(y, m);
        const dv = versionForDateKey(distribution.versions, key);
        const pv = versionForDateKey(priceList.versions, key);
        for (const [name, amount] of [...Object.entries(dv?.monthlyFees ?? {}), ...Object.entries(pv?.monthlyFees ?? {})]) {
          fixedFees[name] = (fixedFees[name] ?? 0) + amount * factor;
        }
      }
      key = addDaysToKey(key, 1);
    }
  }

  const byZone = [...zones.values()].map((z) => ({
    ...z,
    importKWh: Math.round(z.importKWh * 1000) / 1000,
    energyNet: round2(z.energyNet),
    distributionNet: round2(z.distributionNet),
    net: round2(z.energyNet + z.distributionNet),
  }));
  const variableNet = [...zones.values()].reduce((s, z) => s + z.energyNet + z.distributionNet, 0);
  const fixedNet = Object.values(fixedFees).reduce((a, b) => a + b, 0);
  const net = variableNet + fixedNet;
  const gross = net * (1 + contract.vatRate);

  if (totalImport > 0 && estimated / totalImport > 0.05) {
    warnings.push(
      `${Math.round((estimated / totalImport) * 100)}% energii przypisano do stref szacunkowo (dane o zbyt małej rozdzielczości).`,
    );
  }

  return {
    periodStart,
    periodEnd,
    byZone,
    fixedFees: Object.fromEntries(Object.entries(fixedFees).map(([k, v]) => [k, round2(v)])),
    totalImportKWh: Math.round(totalImport * 1000) / 1000,
    totalExportKWh: Math.round(totalExport * 1000) / 1000,
    variableNet: round2(variableNet),
    fixedNet: round2(fixedNet),
    net: round2(net),
    vat: round2(gross - net),
    gross: round2(gross),
    averageGrossPerKWh: totalImport > 0 ? Math.round((gross / totalImport) * 10000) / 10000 : 0,
    estimatedShare: totalImport > 0 ? estimated / totalImport : 0,
    warnings,
  };
}
