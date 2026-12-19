/**
 * Dni ustawowo wolne od pracy w Polsce. W taryfach wielostrefowych
 * są one zwykle traktowane jak weekend (cała doba w strefie tańszej).
 */
import { dateKey } from "./time";

/** Data Wielkanocy (algorytm Meeusa/Jonesa/Butchera, kalendarz gregoriański). */
export function easterSunday(year: number): { month: number; day: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { month, day };
}

function shift(year: number, month: number, day: number, days: number): string {
  const t = new Date(Date.UTC(year, month - 1, day + days));
  return dateKey(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

const cache = new Map<number, Map<string, string>>();

/** Mapa "YYYY-MM-DD" → nazwa święta dla danego roku. */
export function polishHolidays(year: number): Map<string, string> {
  const cached = cache.get(year);
  if (cached) return cached;

  const e = easterSunday(year);
  const list: Array<[string, string]> = [
    [dateKey(year, 1, 1), "Nowy Rok"],
    [shift(year, e.month, e.day, 0), "Wielkanoc"],
    [shift(year, e.month, e.day, 1), "Poniedziałek Wielkanocny"],
    [dateKey(year, 5, 1), "Święto Pracy"],
    [dateKey(year, 5, 3), "Święto Konstytucji 3 Maja"],
    [shift(year, e.month, e.day, 49), "Zesłanie Ducha Świętego"],
    [shift(year, e.month, e.day, 60), "Boże Ciało"],
    [dateKey(year, 8, 15), "Wniebowzięcie NMP"],
    [dateKey(year, 11, 1), "Wszystkich Świętych"],
    [dateKey(year, 11, 11), "Narodowe Święto Niepodległości"],
    [dateKey(year, 12, 25), "Boże Narodzenie (1. dzień)"],
    [dateKey(year, 12, 26), "Boże Narodzenie (2. dzień)"],
  ];
  if (year >= 2011) list.push([dateKey(year, 1, 6), "Trzech Króli"]);
  if (year >= 2025) list.push([dateKey(year, 12, 24), "Wigilia Bożego Narodzenia"]);

  const map = new Map(list);
  cache.set(year, map);
  return map;
}

export function isPolishHoliday(key: string): boolean {
  return polishHolidays(Number(key.slice(0, 4))).has(key);
}
