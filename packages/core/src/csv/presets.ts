import type { CsvMapping } from "./import";

/**
 * Gotowe mapowania dla eksportów z eBOK konkretnych operatorów.
 * Rejestr celowo zaczyna pusty: preset dodajemy dopiero na podstawie
 * prawdziwego (zanonimizowanego) pliku od operatora, razem z testem.
 * Do tego czasu działa automatyczne rozpoznawanie (detectCsvMapping)
 * i kreator mapowania kolumn.
 */
export interface CsvPreset {
  id: string;
  operatorId: string;
  name: string;
  /** Rozpoznanie pliku po nagłówku lub pierwszych wierszach. */
  matches: (firstLines: string) => boolean;
  mapping: CsvMapping;
}

export const csvPresets: CsvPreset[] = [];

export function findPreset(text: string): CsvPreset | undefined {
  const head = text.split(/\r?\n/).slice(0, 30).join("\n");
  return csvPresets.find((p) => p.matches(head));
}
