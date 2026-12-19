import type { SQLiteDatabase } from "expo-sqlite";

/** Kolejne migracje schematu; numer migracji = PRAGMA user_version po jej wykonaniu. */
const MIGRATIONS: string[] = [
  `
  CREATE TABLE settings (
    key TEXT PRIMARY KEY NOT NULL,
    value TEXT NOT NULL
  );
  CREATE TABLE interval_readings (
    start_ms INTEGER PRIMARY KEY NOT NULL,
    end_ms INTEGER NOT NULL,
    import_kwh REAL NOT NULL,
    export_kwh REAL,
    source TEXT NOT NULL,
    quality TEXT NOT NULL
  );
  CREATE TABLE meter_readings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at_ms INTEGER NOT NULL UNIQUE,
    import_registers TEXT NOT NULL,
    export_registers TEXT,
    meter_replaced INTEGER NOT NULL DEFAULT 0,
    note TEXT
  );
  CREATE TABLE imports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    file_name TEXT NOT NULL,
    imported_at_ms INTEGER NOT NULL,
    readings INTEGER NOT NULL,
    row_issues INTEGER NOT NULL,
    first_ms INTEGER,
    last_ms INTEGER
  );
  `,
];

export async function migrateDbIfNeeded(db: SQLiteDatabase): Promise<void> {
  await db.execAsync("PRAGMA journal_mode = WAL;");
  const row = await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version");
  let version = row?.user_version ?? 0;
  while (version < MIGRATIONS.length) {
    const sql = MIGRATIONS[version]!;
    await db.withTransactionAsync(async () => {
      await db.execAsync(sql);
    });
    version++;
    await db.execAsync(`PRAGMA user_version = ${version}`);
  }
}
