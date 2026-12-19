import { describe, expect, it } from "vitest";
import { detectCsvMapping, fromLocal, importCsv, parseCsv, parseDate, parseNumber, parseTime, type CsvMapping } from "../src";

describe("wartości", () => {
  it("liczby w formacie polskim i angielskim", () => {
    expect(parseNumber("1 234,56")).toBe(1234.56);
    expect(parseNumber("1.234,56")).toBe(1234.56);
    expect(parseNumber("1,234.56")).toBe(1234.56);
    expect(parseNumber("0,125")).toBe(0.125);
    expect(parseNumber("12 kWh")).toBe(12);
    expect(parseNumber("")).toBeNaN();
    expect(parseNumber("abc")).toBeNaN();
  });

  it("daty i godziny", () => {
    expect(parseDate("05.01.2026")).toEqual({ year: 2026, month: 1, day: 5 });
    expect(parseDate("2026-01-05 13:00")).toEqual({ year: 2026, month: 1, day: 5 });
    expect(parseDate("31.02.2026")).toBeUndefined();
    expect(parseTime("2026-01-05 13:15:00")).toEqual({ hour: 13, minute: 15 });
    expect(parseTime("13:00 - 14:00")).toEqual({ hour: 13, minute: 0 });
    expect(parseTime("24:00")).toEqual({ hour: 24, minute: 0 });
  });

  it("parser CSV: separator, cudzysłowy, BOM", () => {
    expect(parseCsv('\uFEFFa;"b;c";"d ""x"""\r\n1;2;3\n')).toEqual([
      ["a", "b;c", 'd "x"'],
      ["1", "2", "3"],
    ]);
  });
});

describe("import CSV", () => {
  it("data+godzina końca okresu, wartości w Wh", () => {
    const text = ["Data;Godzina;Energia pobrana [Wh]", "05.01.2026;01:00;1500", "05.01.2026;02:00;250,5"].join("\n");
    const mapping: CsvMapping = {
      headerRow: 0,
      timestamp: { kind: "date+time", dateColumn: 0, timeColumn: 1 },
      timestampMeans: "end",
      intervalMinutes: 60,
      importColumn: 2,
      unit: "Wh",
      timeZone: "Europe/Warsaw",
    };
    const result = importCsv(text, mapping, "test");
    expect(result.rowIssues).toEqual([]);
    expect(result.readings).toHaveLength(2);
    expect(result.readings[0]!.start.getTime()).toBe(fromLocal(2026, 1, 5, 0).getTime());
    expect(result.readings[0]!.importKWh).toBe(1.5);
    expect(result.readings[1]!.importKWh).toBeCloseTo(0.2505);
  });

  it("jesienna powtórzona godzina daje dwa różne okresy", () => {
    const lines = ["czas;pobor_kwh"];
    for (const h of ["00:00", "01:00", "02:00", "02:00", "03:00"]) lines.push(`2026-10-25 ${h};1`);
    const mapping: CsvMapping = {
      headerRow: 0,
      timestamp: { kind: "datetime", column: 0 },
      timestampMeans: "start",
      intervalMinutes: 60,
      importColumn: 1,
      unit: "kWh",
      timeZone: "Europe/Warsaw",
    };
    const result = importCsv(lines.join("\n"), mapping, "test");
    expect(result.readings).toHaveLength(5);
    expect(result.duplicates).toBe(0);
    expect(result.gaps).toEqual([]);
  });

  it("numer godziny 1–25 liczony od północy w dobie 25-godzinnej", () => {
    const lines = ["Data;Godzina;Pobór"];
    for (let h = 1; h <= 25; h++) lines.push(`25.10.2026;${h};1`);
    const mapping: CsvMapping = {
      headerRow: 0,
      timestamp: { kind: "date+index", dateColumn: 0, indexColumn: 1, firstIndex: 1, mode: "elapsed" },
      timestampMeans: "start",
      intervalMinutes: 60,
      importColumn: 2,
      unit: "kWh",
      timeZone: "Europe/Warsaw",
    };
    const result = importCsv(lines.join("\n"), mapping, "test");
    expect(result.readings).toHaveLength(25);
    expect(result.readings.at(-1)!.end.getTime()).toBe(fromLocal(2026, 10, 26).getTime());
    expect(result.gaps).toEqual([]);
  });

  it("raportuje błędne wiersze, nie przerywając importu", () => {
    const text = ["Data;Pobór", "2026-01-05 00:00;1", "2026-01-05 01:00;x", "zła data;1", "2026-01-05 03:00;1"].join("\n");
    const result = importCsv(
      text,
      { headerRow: 0, timestamp: { kind: "datetime", column: 0 }, timestampMeans: "start", intervalMinutes: 60, importColumn: 1, unit: "kWh", timeZone: "Europe/Warsaw" },
      "test",
    );
    expect(result.readings).toHaveLength(2);
    expect(result.rowIssues.map((i) => i.row)).toEqual([3, 4]);
    expect(result.gaps).toHaveLength(1);
  });
});

describe("rozpoznawanie formatu", () => {
  it("plik z nagłówkiem informacyjnym, datą i godziną końca okresu, poborem i oddaniem", () => {
    const text = [
      "Punkt poboru;PL0000000000000000000000",
      "Okres;01.01.2026 - 31.01.2026",
      "",
      "Data;Godzina;Energia pobrana [kWh];Energia oddana [kWh]",
      "05.01.2026;01:00;0,412;0",
      "05.01.2026;02:00;0,388;0",
      "05.01.2026;03:00;0,401;0",
    ].join("\n");
    const s = detectCsvMapping(text);
    expect(s.mapping).toMatchObject({
      delimiter: ";",
      headerRow: 2,
      timestamp: { kind: "date+time", dateColumn: 0, timeColumn: 1 },
      timestampMeans: "end",
      intervalMinutes: 60,
      importColumn: 2,
      exportColumn: 3,
      unit: "kWh",
    });
    expect(s.confidence).toBeGreaterThan(0.7);
    const imported = importCsv(text, s.mapping!, "auto");
    expect(imported.readings).toHaveLength(3);
    expect(imported.readings[0]!.start.getTime()).toBe(fromLocal(2026, 1, 5, 0).getTime());
  });

  it("dane 15-minutowe z datą i czasem w jednej kolumnie", () => {
    const lines = ["timestamp,import_wh"];
    for (let m = 0; m < 8; m++) lines.push(`2026-01-05 ${String(Math.floor(m / 4)).padStart(2, "0")}:${String((m % 4) * 15).padStart(2, "0")},100`);
    const s = detectCsvMapping(lines.join("\n"));
    expect(s.mapping).toMatchObject({ delimiter: ",", intervalMinutes: 15, timestampMeans: "start", unit: "Wh" });
  });

  it("numer godziny w dobie", () => {
    const lines = ["Data;Godzina;Zużycie"];
    for (let h = 1; h <= 24; h++) lines.push(`05.01.2026;${h};0,5`);
    const s = detectCsvMapping(lines.join("\n"));
    expect(s.mapping?.timestamp).toEqual({ kind: "date+index", dateColumn: 0, indexColumn: 1, firstIndex: 1, mode: "elapsed" });
    expect(s.mapping?.importColumn).toBe(2);
  });
});
