import { calculateCost, type CostBreakdown } from "./cost";
import { classifyReadings } from "./data/classify";
import { maxIntervalMinutes } from "./data/series";
import type { IntervalReading } from "./data/types";
import type { Contract } from "./tariff/types";

export interface ComparisonCandidate {
  label: string;
  contract: Contract;
}

export interface ComparisonResult {
  label: string;
  cost: CostBreakdown;
  /** Różnica brutto względem pierwszej pozycji (zwykle obecna umowa); ujemna = taniej. */
  diffVsFirstGross: number;
  rank: number;
}

export interface Comparison {
  results: ComparisonResult[];
  /** Dokładne tylko dla danych godzinowych lub gęstszych. */
  exact: boolean;
  warnings: string[];
}

/**
 * Przelicza te same odczyty według kilku umów. Pierwsza pozycja jest punktem odniesienia.
 * Wyniki są posortowane od najtańszej.
 */
export function compareTariffs(readings: IntervalReading[], candidates: ComparisonCandidate[]): Comparison {
  if (candidates.length === 0) return { results: [], exact: true, warnings: [] };
  if (readings.length === 0) return { results: [], exact: true, warnings: ["Brak odczytów do porównania."] };
  const warnings: string[] = [];
  const exact = maxIntervalMinutes(readings) <= 60;
  if (!exact) {
    warnings.push("Dane mają rozdzielczość większą niż 1 godzina – porównanie taryf strefowych jest szacunkowe.");
  }

  const starts = readings.map((r) => r.start.getTime());
  const ends = readings.map((r) => r.end.getTime());
  const period = {
    periodStart: new Date(Math.min(...starts)),
    periodEnd: new Date(Math.max(...ends)),
  };

  const costs = candidates.map((c) => ({
    label: c.label,
    cost: calculateCost(classifyReadings(readings, c.contract.distribution), c.contract, period),
  }));
  const baseline = costs[0]!.cost.gross;
  const results = costs
    .map((c) => ({ ...c, diffVsFirstGross: Math.round((c.cost.gross - baseline) * 100) / 100, rank: 0 }))
    .sort((a, b) => a.cost.gross - b.cost.gross)
    .map((r, i) => ({ ...r, rank: i + 1 }));
  return { results, exact, warnings };
}
