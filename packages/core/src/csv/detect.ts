import { detectDelimiter, parseCsv, type Delimiter } from "./parse";
import type { CsvMapping, TimestampSpec } from "./import";
import { parseDate, parseNumber, parseTime } from "./values";

/**
 * Propozycja mapowania kolumn dla nieznanego pliku. Wynik pokazujemy
 * użytkownikowi w kreatorze do potwierdzenia lub poprawy, nigdy nie
 * importujemy „w ciemno”.
 */
export interface MappingSuggestion {
  mapping?: CsvMapping;
  /** 0–1: jak pewne jest rozpoznanie. */
  confidence: number;
  headers: string[];
  /** Kilka pierwszych wierszy danych do podglądu w kreatorze. */
  preview: string[][];
  notes: string[];
}

const IMPORT_RE = /pob[oó]r|pobran|zu[zż]yci|import|a\+|1\.8\.0|energia czynna(?! odd)/i;
const EXPORT_RE = /oddan|eksport|export|a-(?!\w)|2\.8\.0|produkcj/i;
const DATE_RE = /data|date|dzie[nń]|doba|czas|time|okres|timestamp/i;
const TIME_RE = /godz|hour|czas|time|okres|interwa|kwadrans/i;

export function detectCsvMapping(text: string): MappingSuggestion {
  const delimiter: Delimiter = detectDelimiter(text);
  const rows = parseCsv(text, delimiter);
  const notes: string[] = [];

  // Początek danych: pierwszy blok (do 3) kolejnych wierszy z datą i tą samą liczbą kolumn.
  // Nagłówek to wiersz tuż przed nim, jeśli sam nie zawiera dat. Wiersze informacyjne
  // na początku pliku (np. "Okres;01.01.2026 - 31.01.2026") są pomijane.
  const hasDate = (r: string[]) => r.some((c) => parseDate(c));
  let dataStart = -1;
  for (let i = 0; i < Math.min(rows.length, 50); i++) {
    const block = rows.slice(i, i + 3);
    if (block.length >= 2 && block.every((r) => hasDate(r) && r.length >= 2 && r.length === rows[i]!.length)) {
      dataStart = i;
      break;
    }
  }
  const headerRow = dataStart - 1; // import pomija wszystko do tego wiersza włącznie
  const headers = headerRow >= 0 && !hasDate(rows[headerRow]!) ? rows[headerRow]!.map((h) => h.trim()) : [];
  const data = dataStart < 0 ? [] : rows.slice(dataStart).filter(hasDate);
  const sample = data.slice(0, 200);
  const preview = data.slice(0, 5);
  const width = Math.max(0, ...sample.map((r) => r.length));
  const header = (i: number) => headers[i] ?? "";

  if (sample.length < 2) {
    return { confidence: 0, headers, preview, notes: ["Nie znaleziono wierszy z datami."] };
  }

  const share = (col: number, test: (v: string) => boolean) =>
    sample.filter((r) => test(r[col] ?? "")).length / sample.length;

  // Kolumna daty.
  const dateCols = [...Array(width).keys()].filter((c) => share(c, (v) => !!parseDate(v)) > 0.9);
  const dateColumn = dateCols.find((c) => DATE_RE.test(header(c))) ?? dateCols[0];
  if (dateColumn === undefined) return { confidence: 0, headers, preview, notes: ["Nie znaleziono kolumny z datą."] };

  let timestamp: TimestampSpec;
  let confidence = 0.5;
  const dateHasTime = share(dateColumn, (v) => !!parseTime(v)) > 0.9;
  const numericCols = [...Array(width).keys()].filter(
    (c) => c !== dateColumn && share(c, (v) => Number.isFinite(parseNumber(v))) > 0.9,
  );

  if (dateHasTime) {
    timestamp = { kind: "datetime", column: dateColumn };
    confidence += 0.2;
  } else {
    const timeCol = [...Array(width).keys()].find(
      (c) => c !== dateColumn && share(c, (v) => /^\s*\d{1,2}:\d{2}/.test(v)) > 0.9,
    );
    const indexCol = numericCols.find((c) => {
      const values = sample.map((r) => parseNumber(r[c] ?? ""));
      return values.every((v) => Number.isInteger(v) && v >= 0 && v <= 100) && (TIME_RE.test(header(c)) || values.includes(24));
    });
    if (timeCol !== undefined) {
      timestamp = { kind: "date+time", dateColumn, timeColumn: timeCol };
      confidence += 0.2;
    } else if (indexCol !== undefined) {
      const values = sample.map((r) => parseNumber(r[indexCol] ?? ""));
      const firstIndex = values.includes(0) ? 0 : 1;
      timestamp = { kind: "date+index", dateColumn, indexColumn: indexCol, firstIndex, mode: "elapsed" };
      notes.push(
        `Czas w postaci numeru okresu (od ${firstIndex}). Przyjęto liczenie od północy – sprawdź dni zmiany czasu.`,
      );
      confidence += 0.1;
    } else {
      return { confidence: 0.1, headers, preview, notes: ["Nie rozpoznano godzin – plik może zawierać dane dobowe."] };
    }
  }

  // Kolumny energii.
  const valueCols = numericCols.filter(
    (c) => timestamp.kind !== "date+index" || c !== (timestamp as { indexColumn: number }).indexColumn,
  );
  let importColumn = valueCols.find((c) => IMPORT_RE.test(header(c)) && !EXPORT_RE.test(header(c)));
  const exportColumn = valueCols.find((c) => EXPORT_RE.test(header(c)));
  if (importColumn === undefined) {
    importColumn = valueCols.find((c) => c !== exportColumn);
    if (importColumn !== undefined) notes.push(`Nie rozpoznano kolumny poboru po nazwie – wybrano „${header(importColumn) || `kolumnę ${importColumn + 1}`}”.`);
  } else confidence += 0.2;
  if (importColumn === undefined) return { confidence: 0.1, headers, preview, notes: [...notes, "Nie znaleziono kolumny z wartościami energii."] };

  const unitHeader = header(importColumn);
  const unit: CsvMapping["unit"] = /(?<!k)wh\b/i.test(unitHeader) && !/kwh/i.test(unitHeader) ? "Wh" : "kWh";

  // Rozdzielczość i znaczenie znacznika czasu na podstawie pierwszych wierszy.
  const minutesOf = (r: string[]): number | undefined => {
    if (timestamp.kind === "date+index") return undefined;
    const t = parseTime(timestamp.kind === "datetime" ? r[timestamp.column] ?? "" : r[timestamp.timeColumn] ?? "");
    return t ? t.hour * 60 + t.minute : undefined;
  };
  let intervalMinutes = 60;
  let timestampMeans: CsvMapping["timestampMeans"] = "start";
  if (timestamp.kind === "date+index") {
    const maxIndex = Math.max(...sample.map((r) => parseNumber(r[timestamp.indexColumn] ?? "")));
    intervalMinutes = maxIndex > 25 ? 15 : 60;
  } else {
    const diffs: number[] = [];
    for (let i = 1; i < Math.min(sample.length, 50); i++) {
      const a = minutesOf(sample[i - 1]!);
      const b = minutesOf(sample[i]!);
      if (a !== undefined && b !== undefined && b > a) diffs.push(b - a);
    }
    if (diffs.length) intervalMinutes = Math.min(...diffs);
    const allMinutes = sample.map(minutesOf);
    const first = allMinutes[0];
    const timesText = sample.map((r) => (timestamp.kind === "datetime" ? r[timestamp.column] : r[timestamp.timeColumn]) ?? "");
    if (timesText.some((t) => /24:00/.test(t)) || first === intervalMinutes) {
      timestampMeans = "end";
      notes.push("Godziny wyglądają na koniec okresów (np. 01:00 = 00:00–01:00).");
    }
    const hasRange = timesText.some((t) => /\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}/.test(t));
    if (hasRange) {
      timestampMeans = "start";
      notes.push("Wykryto zakresy godzin – użyto początku zakresu.");
    }
  }
  if (![15, 30, 60].includes(intervalMinutes)) {
    notes.push(`Nietypowy krok czasu: ${intervalMinutes} min.`);
    confidence -= 0.2;
  }

  return {
    mapping: {
      delimiter,
      headerRow,
      timestamp,
      timestampMeans,
      intervalMinutes,
      importColumn,
      ...(exportColumn !== undefined && exportColumn !== importColumn ? { exportColumn } : {}),
      unit,
      timeZone: "Europe/Warsaw",
    },
    confidence: Math.max(0, Math.min(1, confidence)),
    headers,
    preview,
    notes,
  };
}
