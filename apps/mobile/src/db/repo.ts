import type { IntervalReading, MeterReading, Quality } from "@energy-analyzer/core";
import type { SQLiteDatabase } from "expo-sqlite";
import type { Profile } from "../lib/profile";

// ---------- Profil ----------

export async function loadProfile(db: SQLiteDatabase): Promise<Profile | null> {
  const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM settings WHERE key = 'profile'");
  return row ? (JSON.parse(row.value) as Profile) : null;
}

export async function saveProfile(db: SQLiteDatabase, profile: Profile): Promise<void> {
  await db.runAsync("INSERT OR REPLACE INTO settings (key, value) VALUES ('profile', ?)", JSON.stringify(profile));
}

// ---------- Dane pomiarowe (przedziały) ----------

interface IntervalRow {
  start_ms: number;
  end_ms: number;
  import_kwh: number;
  export_kwh: number | null;
  source: string;
  quality: string;
}

const CHUNK = 150; // 6 parametrów na wiersz, daleko poniżej limitu SQLite

/**
 * Zapisuje zaimportowane odczyty. Nowy import zastępuje dane w swoim zakresie czasu,
 * dzięki czemu ponowny import (np. 15-min zamiast godzinowych) nie liczy energii podwójnie.
 */
export async function saveImport(db: SQLiteDatabase, fileName: string, readings: IntervalReading[], rowIssues: number): Promise<void> {
  if (readings.length === 0) return;
  const first = Math.min(...readings.map((r) => r.start.getTime()));
  const last = Math.max(...readings.map((r) => r.end.getTime()));
  await db.withTransactionAsync(async () => {
    await db.runAsync("DELETE FROM interval_readings WHERE start_ms < ? AND end_ms > ?", last, first);
    for (let i = 0; i < readings.length; i += CHUNK) {
      const chunk = readings.slice(i, i + CHUNK);
      const placeholders = chunk.map(() => "(?, ?, ?, ?, ?, ?)").join(", ");
      const params = chunk.flatMap((r) => [
        r.start.getTime(),
        r.end.getTime(),
        r.importKWh,
        r.exportKWh ?? null,
        r.source,
        r.quality,
      ]);
      await db.runAsync(
        `INSERT OR REPLACE INTO interval_readings (start_ms, end_ms, import_kwh, export_kwh, source, quality) VALUES ${placeholders}`,
        params,
      );
    }
    await db.runAsync(
      "INSERT INTO imports (file_name, imported_at_ms, readings, row_issues, first_ms, last_ms) VALUES (?, ?, ?, ?, ?, ?)",
      fileName,
      Date.now(),
      readings.length,
      rowIssues,
      first,
      last,
    );
  });
}

export async function loadIntervals(db: SQLiteDatabase, start?: Date, end?: Date): Promise<IntervalReading[]> {
  const rows =
    start && end
      ? await db.getAllAsync<IntervalRow>(
          "SELECT * FROM interval_readings WHERE start_ms >= ? AND start_ms < ? ORDER BY start_ms",
          start.getTime(),
          end.getTime(),
        )
      : await db.getAllAsync<IntervalRow>("SELECT * FROM interval_readings ORDER BY start_ms");
  return rows.map((r) => ({
    start: new Date(r.start_ms),
    end: new Date(r.end_ms),
    importKWh: r.import_kwh,
    ...(r.export_kwh !== null ? { exportKWh: r.export_kwh } : {}),
    source: r.source,
    quality: r.quality as Quality,
  }));
}

export interface DataSummary {
  intervalCount: number;
  firstMs: number | null;
  lastMs: number | null;
  meterCount: number;
}

export async function loadSummary(db: SQLiteDatabase): Promise<DataSummary> {
  const i = await db.getFirstAsync<{ n: number; first: number | null; last: number | null }>(
    "SELECT COUNT(*) AS n, MIN(start_ms) AS first, MAX(end_ms) AS last FROM interval_readings",
  );
  const m = await db.getFirstAsync<{ n: number }>("SELECT COUNT(*) AS n FROM meter_readings");
  return { intervalCount: i?.n ?? 0, firstMs: i?.first ?? null, lastMs: i?.last ?? null, meterCount: m?.n ?? 0 };
}

export interface ImportRecord {
  id: number;
  fileName: string;
  importedAt: Date;
  readings: number;
  rowIssues: number;
}

export async function loadImports(db: SQLiteDatabase): Promise<ImportRecord[]> {
  const rows = await db.getAllAsync<{ id: number; file_name: string; imported_at_ms: number; readings: number; row_issues: number }>(
    "SELECT * FROM imports ORDER BY imported_at_ms DESC LIMIT 20",
  );
  return rows.map((r) => ({
    id: r.id,
    fileName: r.file_name,
    importedAt: new Date(r.imported_at_ms),
    readings: r.readings,
    rowIssues: r.row_issues,
  }));
}

// ---------- Ręczne odczyty licznika ----------

export interface StoredMeterReading extends MeterReading {
  id: number;
}

export async function loadMeterReadings(db: SQLiteDatabase): Promise<StoredMeterReading[]> {
  const rows = await db.getAllAsync<{
    id: number;
    at_ms: number;
    import_registers: string;
    export_registers: string | null;
    meter_replaced: number;
    note: string | null;
  }>("SELECT * FROM meter_readings ORDER BY at_ms");
  return rows.map((r) => ({
    id: r.id,
    at: new Date(r.at_ms),
    importRegisters: JSON.parse(r.import_registers) as Record<string, number>,
    ...(r.export_registers ? { exportRegisters: JSON.parse(r.export_registers) as Record<string, number> } : {}),
    ...(r.meter_replaced ? { meterReplaced: true } : {}),
    ...(r.note ? { note: r.note } : {}),
  }));
}

export async function addMeterReading(db: SQLiteDatabase, reading: MeterReading): Promise<void> {
  await db.runAsync(
    "INSERT OR REPLACE INTO meter_readings (at_ms, import_registers, export_registers, meter_replaced, note) VALUES (?, ?, ?, ?, ?)",
    reading.at.getTime(),
    JSON.stringify(reading.importRegisters),
    reading.exportRegisters ? JSON.stringify(reading.exportRegisters) : null,
    reading.meterReplaced ? 1 : 0,
    reading.note ?? null,
  );
}

export async function deleteMeterReading(db: SQLiteDatabase, id: number): Promise<void> {
  await db.runAsync("DELETE FROM meter_readings WHERE id = ?", id);
}

export async function clearAllData(db: SQLiteDatabase): Promise<void> {
  await db.execAsync("DELETE FROM interval_readings; DELETE FROM meter_readings; DELETE FROM imports;");
}
