import { calculateCost, type CostBreakdown } from "../cost";
import type { ZonedEnergy } from "../data/types";
import type { Contract, ZoneId } from "../tariff/types";

/** Dane przepisane z faktury: okres i zużycie w strefach. */
export interface InvoiceEntry {
  periodStart: Date;
  periodEnd: Date;
  importKWhByZone: Record<ZoneId, number>;
  exportKWhByZone?: Record<ZoneId, number>;
  /** Kwota brutto z faktury (bez rozliczeń, nadpłat i prognoz), zł. */
  grossAmount?: number;
}

export function invoiceToZonedEnergy(entry: InvoiceEntry): ZonedEnergy[] {
  return Object.entries(entry.importKWhByZone).map(([zone, kwh]) => ({
    start: entry.periodStart,
    end: entry.periodEnd,
    zone,
    importKWh: kwh,
    exportKWh: entry.exportKWhByZone?.[zone] ?? 0,
    quality: "manual" as const,
  }));
}

export interface InvoiceCheck {
  calculated: CostBreakdown;
  invoiceGross?: number;
  /** Faktura minus wyliczenie, zł; dodatnia = faktura wyższa. */
  differenceGross?: number;
  /** Różnica mieści się w tolerancji. */
  matches?: boolean;
}

/** Porównuje kwotę z faktury z wyliczeniem według umowy. Domyślna tolerancja: 1 zł lub 1%. */
export function checkInvoice(entry: InvoiceEntry, contract: Contract, tolerance?: { absolute?: number; relative?: number }): InvoiceCheck {
  const calculated = calculateCost(invoiceToZonedEnergy(entry), contract, {
    periodStart: entry.periodStart,
    periodEnd: entry.periodEnd,
  });
  if (entry.grossAmount === undefined) return { calculated };
  const differenceGross = Math.round((entry.grossAmount - calculated.gross) * 100) / 100;
  const allowed = Math.max(tolerance?.absolute ?? 1, (tolerance?.relative ?? 0.01) * entry.grossAmount);
  return { calculated, invoiceGross: entry.grossAmount, differenceGross, matches: Math.abs(differenceGross) <= allowed };
}
