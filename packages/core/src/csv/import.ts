import type { IntervalReading } from "../data/types";
import { normalizeSeries, findGaps, type Gap } from "../data/series";
import { addDaysToKey, dateKey, fromLocal, isAmbiguousLocal, parseDateKey } from "../time";
import { parseCsv, type Delimiter } from "./parse";
import { parseDate, parseNumber, parseTime } from "./values";

/** Sposób zapisu czasu w pliku. */
export type TimestampSpec =
  /** Data i godzina w jednej kolumnie. */
  | { kind: "datetime"; column: number }
  /** Data i godzina w osobnych kolumnach. */
  | { kind: "date+time"; dateColumn: number; timeColumn: number }
  /**
   * Data i numer okresu w dobie (np. godzina 1–24/25 albo kwadrans 1–96/100).
   * mode "elapsed": numer liczy okresy od północy (doba 23/25 h ma 23/25 godzin),
   * mode "wallClock": numer to godzina zegarowa (przy zmianie czasu numer się pomija lub powtarza).
   */
  | { kind: "date+index"; dateColumn: number; indexColumn: number; firstIndex: 0 | 1; mode: "elapsed" | "wallClock" };

export interface CsvMapping {
  delimiter?: Delimiter;
  /** Indeks wiersza nagłówka (wiersze wcześniej są pomijane). -1 = brak nagłówka. */
  headerRow: number;
  timestamp: TimestampSpec;
  /** Czy czas w pliku oznacza początek czy koniec okresu (np. "01:00" = okres 00:00–01:00). */
  timestampMeans: "start" | "end";
  intervalMinutes: number;
  importColumn: number;
  exportColumn?: number;
  unit: "kWh" | "Wh";
  timeZone: "Europe/Warsaw" | "UTC";
}

export interface CsvRowIssue {
  row: number;
  message: string;
}

export interface CsvImportResult {
  readings: IntervalReading[];
  rowIssues: CsvRowIssue[];
  duplicates: number;
  gaps: Gap[];
}

function cell(row: string[], index: number): string {
  return row[index] ?? "";
}

/** Importuje plik według mapowania. Błędne wiersze są raportowane, a nie przerywają importu. */
export function importCsv(text: string, mapping: CsvMapping, source: string): CsvImportResult {
  const rows = parseCsv(text, mapping.delimiter);
  const interval = mapping.intervalMinutes * 60_000;
  const factor = mapping.unit === "Wh" ? 0.001 : 1;
  const readings: IntervalReading[] = [];
  const rowIssues: CsvRowIssue[] = [];
  const usedInstants = new Set<number>();

  const toInstant = (key: string, hour: number, minute: number): Date => {
    const [y, m, d] = parseDateKey(key);
    if (hour === 24) {
      const [ny, nm, nd] = parseDateKey(addDaysToKey(key, 1));
      return mapping.timeZone === "UTC" ? new Date(Date.UTC(ny, nm - 1, nd)) : fromLocal(ny, nm, nd);
    }
    if (mapping.timeZone === "UTC") return new Date(Date.UTC(y, m - 1, d, hour, minute));
    // Powtórzona godzina jesienią: pierwsze wystąpienie = czas letni, kolejne = zimowy.
    if (isAmbiguousLocal(y, m, d, hour, minute)) {
      const first = fromLocal(y, m, d, hour, minute, { fold: 0 });
      return usedInstants.has(first.getTime()) ? fromLocal(y, m, d, hour, minute, { fold: 1 }) : first;
    }
    return fromLocal(y, m, d, hour, minute);
  };

  /** Początek okresu opisanego wierszem. */
  const rowStart = (row: string[]): Date => {
    const ts = mapping.timestamp;
    if (ts.kind === "date+index") {
      const date = parseDate(cell(row, ts.dateColumn));
      const index = parseNumber(cell(row, ts.indexColumn));
      if (!date || !Number.isInteger(index)) throw new Error("nie rozpoznano daty lub numeru okresu");
      const offset = index - ts.firstIndex; // 0 = pierwszy okres doby
      if (ts.mode === "elapsed" || mapping.timeZone === "UTC") {
        const midnight =
          mapping.timeZone === "UTC"
            ? new Date(Date.UTC(date.year, date.month - 1, date.day))
            : fromLocal(date.year, date.month, date.day);
        return new Date(midnight.getTime() + offset * interval);
      }
      const minutes = offset * mapping.intervalMinutes;
      const instant = toInstant(dateKey(date.year, date.month, date.day), Math.floor(minutes / 60), minutes % 60);
      usedInstants.add(instant.getTime());
      return instant; // numer okresu zawsze opisuje okres od jego początku
    }
    const dateText = ts.kind === "datetime" ? cell(row, ts.column) : cell(row, ts.dateColumn);
    const timeText = ts.kind === "datetime" ? cell(row, ts.column) : cell(row, ts.timeColumn);
    const date = parseDate(dateText);
    const time = parseTime(timeText);
    if (!date || !time) throw new Error("nie rozpoznano daty lub godziny");
    const instant = toInstant(dateKey(date.year, date.month, date.day), time.hour, time.minute);
    usedInstants.add(instant.getTime());
    return mapping.timestampMeans === "end" ? new Date(instant.getTime() - interval) : instant;
  };

  for (let r = mapping.headerRow + 1; r < rows.length; r++) {
    const row = rows[r]!;
    try {
      const start = rowStart(row);
      const imp = parseNumber(cell(row, mapping.importColumn));
      if (!Number.isFinite(imp)) throw new Error(`nieprawidłowa wartość poboru "${cell(row, mapping.importColumn)}"`);
      let exp: number | undefined;
      if (mapping.exportColumn !== undefined) {
        const raw = cell(row, mapping.exportColumn);
        const v = parseNumber(raw);
        if (raw.trim() !== "" && !Number.isFinite(v)) throw new Error(`nieprawidłowa wartość oddania "${raw}"`);
        if (Number.isFinite(v)) exp = v * factor;
      }
      readings.push({
        start,
        end: new Date(start.getTime() + interval),
        importKWh: imp * factor,
        ...(exp !== undefined ? { exportKWh: exp } : {}),
        source,
        quality: "measured",
      });
    } catch (e) {
      rowIssues.push({ row: r + 1, message: (e as Error).message });
    }
  }

  const normalized = normalizeSeries(readings);
  return {
    readings: normalized.readings,
    rowIssues,
    duplicates: normalized.issues.filter((i) => i.kind !== "invalid").length,
    gaps: findGaps(normalized.readings),
  };
}
