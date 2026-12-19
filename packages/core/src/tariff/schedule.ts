import { isPolishHoliday } from "../holidays";
import { toLocal, type LocalParts } from "../time";
import type { DayType, TimeWindow, ZoneId, ZoneSchedule } from "./types";

/** "HH:MM" → minuta doby (0–1440). */
export function parseHHMM(text: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!match) throw new Error(`Nieprawidłowa godzina "${text}", oczekiwano HH:MM`);
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  if (Number(match[2]) > 59 || minutes > 1440) throw new Error(`Godzina poza zakresem: "${text}"`);
  return minutes;
}

/** Czy minuta doby mieści się w oknie (from === to oznacza całą dobę). */
export function windowContains(window: TimeWindow, minuteOfDay: number): boolean {
  return inWindow([parseHHMM(window.from), parseHHMM(window.to)], minuteOfDay);
}

export function dayTypeOf(local: LocalParts, calendar: ZoneSchedule["holidayCalendar"]): DayType {
  if (calendar === "PL" && isPolishHoliday(local.dateKey)) return "holiday";
  if (local.weekday === 0) return "sunday";
  if (local.weekday === 6) return "saturday";
  return "workday";
}

interface CompiledRule {
  zone: ZoneId;
  days?: Set<DayType>;
  months?: Set<number>;
  windows: Array<[from: number, to: number]>;
}

const compiled = new WeakMap<ZoneSchedule, CompiledRule[]>();

/** Godziny okien parsowane raz na harmonogram (obliczenia na rok danych 15-min to dziesiątki tysięcy wywołań). */
function compile(schedule: ZoneSchedule): CompiledRule[] {
  let rules = compiled.get(schedule);
  if (!rules) {
    rules = schedule.rules.map((r) => ({
      zone: r.zone,
      ...(r.days ? { days: new Set(r.days) } : {}),
      ...(r.months ? { months: new Set(r.months) } : {}),
      windows: r.windows.map((w) => [parseHHMM(w.from), parseHHMM(w.to)] as [number, number]),
    }));
    compiled.set(schedule, rules);
  }
  return rules;
}

function inWindow([from, to]: [number, number], minute: number): boolean {
  if (from === to) return true;
  return from < to ? minute >= from && minute < to : minute >= from || minute < to;
}

/** Strefa taryfowa obowiązująca w danym momencie. */
export function zoneAt(schedule: ZoneSchedule, instant: Date | number): ZoneId {
  const local = toLocal(instant);
  const day = dayTypeOf(local, schedule.holidayCalendar);
  for (const rule of compile(schedule)) {
    if (rule.days && !rule.days.has(day)) continue;
    if (rule.months && !rule.months.has(local.month)) continue;
    if (rule.windows.some((w) => inWindow(w, local.minuteOfDay))) return rule.zone;
  }
  return schedule.defaultZone;
}

const QUARTER = 15 * 60_000;

export interface Segment<K> {
  start: Date;
  end: Date;
  key: K;
}

/**
 * Dzieli przedział [start, end) na odcinki o stałej wartości `keyAt`.
 * Zakłada, że wartość może się zmieniać tylko na granicach kwadransów UTC
 * (taryfy mają granice co 15 min, a przesunięcia czasu polskiego są całogodzinne).
 */
export function segmentBy<K>(start: Date, end: Date, keyAt: (instant: number) => K): Segment<K>[] {
  const segments: Segment<K>[] = [];
  let cursor = start.getTime();
  const endMs = end.getTime();
  while (cursor < endMs) {
    const key = keyAt(cursor);
    let next = Math.min(endMs, Math.floor(cursor / QUARTER) * QUARTER + QUARTER);
    while (next < endMs && keyAt(next) === key) next = Math.min(endMs, next + QUARTER);
    segments.push({ start: new Date(cursor), end: new Date(next), key });
    cursor = next;
  }
  return segments;
}
