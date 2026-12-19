/**
 * Czas lokalny Polski (Europe/Warsaw) bez zależności od Intl.
 *
 * Polska stosuje unijną regułę zmiany czasu (od 1996 r.):
 * czas letni (UTC+2) od ostatniej niedzieli marca 01:00 UTC
 * do ostatniej niedzieli października 01:00 UTC, poza tym UTC+1.
 *
 * Wszystkie momenty w rdzeniu są przechowywane jako `Date` (UTC);
 * strefy taryfowe liczy się zawsze od czasu lokalnego.
 */

const MINUTE = 60_000;
const DAY = 86_400_000;

function lastSundayOfMonth(year: number, monthIndex: number): number {
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0));
  return lastDay.getUTCDate() - lastDay.getUTCDay();
}

/** Czy w danym momencie obowiązuje w Polsce czas letni. */
export function isSummerTime(instant: Date | number): boolean {
  const ms = typeof instant === "number" ? instant : instant.getTime();
  const year = new Date(ms).getUTCFullYear();
  const start = Date.UTC(year, 2, lastSundayOfMonth(year, 2), 1);
  const end = Date.UTC(year, 9, lastSundayOfMonth(year, 9), 1);
  return ms >= start && ms < end;
}

/** Przesunięcie czasu polskiego względem UTC w minutach (60 lub 120). */
export function warsawOffsetMinutes(instant: Date | number): number {
  return isSummerTime(instant) ? 120 : 60;
}

export interface LocalParts {
  year: number;
  /** 1–12 */
  month: number;
  day: number;
  hour: number;
  minute: number;
  /** 0 = niedziela … 6 = sobota */
  weekday: number;
  /** Minuta doby 0–1439 */
  minuteOfDay: number;
  /** "YYYY-MM-DD" */
  dateKey: string;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function dateKey(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Rozkłada moment na składowe czasu lokalnego w Polsce. */
export function toLocal(instant: Date | number): LocalParts {
  const ms = typeof instant === "number" ? instant : instant.getTime();
  const shifted = new Date(ms + warsawOffsetMinutes(ms) * MINUTE);
  const year = shifted.getUTCFullYear();
  const month = shifted.getUTCMonth() + 1;
  const day = shifted.getUTCDate();
  const hour = shifted.getUTCHours();
  const minute = shifted.getUTCMinutes();
  return {
    year,
    month,
    day,
    hour,
    minute,
    weekday: shifted.getUTCDay(),
    minuteOfDay: hour * 60 + minute,
    dateKey: dateKey(year, month, day),
  };
}

export class NonexistentLocalTimeError extends Error {
  constructor(text: string) {
    super(`Czas ${text} nie istnieje w Polsce (przestawienie zegara na czas letni)`);
    this.name = "NonexistentLocalTimeError";
  }
}

export interface FromLocalOptions {
  /**
   * Przy godzinie powtórzonej jesienią (02:00–02:59) wybiera wystąpienie:
   * 0 = pierwsze (jeszcze czas letni), 1 = drugie (już czas zimowy).
   */
  fold?: 0 | 1;
}

/**
 * Zamienia czas lokalny w Polsce na moment UTC.
 * Godzina 24:00 jest dozwolona i oznacza północ dnia następnego.
 */
export function fromLocal(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  options: FromLocalOptions = {},
): Date {
  const naive = Date.UTC(year, month - 1, day, hour, minute);
  const candidates = [naive - 120 * MINUTE, naive - 60 * MINUTE].filter(
    (utc) => utc + warsawOffsetMinutes(utc) * MINUTE === naive,
  );
  if (candidates.length === 0) {
    throw new NonexistentLocalTimeError(`${dateKey(year, month, day)} ${pad(hour)}:${pad(minute)}`);
  }
  const pick = candidates.length === 2 && options.fold === 1 ? candidates[1] : candidates[0];
  return new Date(pick!);
}

/** Czy czas lokalny jest niejednoznaczny (powtórzona godzina jesienią). */
export function isAmbiguousLocal(year: number, month: number, day: number, hour: number, minute = 0): boolean {
  const naive = Date.UTC(year, month - 1, day, hour, minute);
  return [naive - 120 * MINUTE, naive - 60 * MINUTE].every(
    (utc) => utc + warsawOffsetMinutes(utc) * MINUTE === naive,
  );
}

/** Początek doby lokalnej (północ) zawierającej dany moment. */
export function startOfLocalDay(instant: Date | number): Date {
  const p = toLocal(instant);
  return fromLocal(p.year, p.month, p.day);
}

/** Dodaje dni kalendarzowe do daty "YYYY-MM-DD". */
export function addDaysToKey(key: string, days: number): string {
  const [y, m, d] = parseDateKey(key);
  const t = new Date(Date.UTC(y, m - 1, d) + days * DAY);
  return dateKey(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

export function parseDateKey(key: string): [number, number, number] {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) throw new Error(`Nieprawidłowa data "${key}", oczekiwano YYYY-MM-DD`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Liczba godzin w dobie lokalnej (23, 24 lub 25). */
export function hoursInLocalDay(key: string): number {
  const [y, m, d] = parseDateKey(key);
  const [ny, nm, nd] = parseDateKey(addDaysToKey(key, 1));
  return (fromLocal(ny, nm, nd).getTime() - fromLocal(y, m, d).getTime()) / 3_600_000;
}

/** Granice doby lokalnej jako momenty UTC: [początek, koniec). */
export function localDayBounds(key: string): [Date, Date] {
  const [y, m, d] = parseDateKey(key);
  const [ny, nm, nd] = parseDateKey(addDaysToKey(key, 1));
  return [fromLocal(y, m, d), fromLocal(ny, nm, nd)];
}
