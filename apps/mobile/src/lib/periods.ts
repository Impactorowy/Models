import { fromLocal, toLocal } from "@energy-analyzer/core";

export type PeriodId = "this_month" | "last_month" | "last_30_days" | "this_year" | "all";

export interface Period {
  id: PeriodId;
  label: string;
  /** [start, end); undefined = bez ograniczenia */
  start?: Date;
  end?: Date;
}

export const PERIOD_LABELS: Record<PeriodId, string> = {
  this_month: "Ten miesiąc",
  last_month: "Poprzedni miesiąc",
  last_30_days: "Ostatnie 30 dni",
  this_year: "Ten rok",
  all: "Wszystko",
};

/** Okres w czasie polskim liczony względem `now`. */
export function periodRange(id: PeriodId, now: Date = new Date()): Period {
  const t = toLocal(now);
  const label = PERIOD_LABELS[id];
  switch (id) {
    case "this_month":
      return { id, label, start: fromLocal(t.year, t.month, 1), end: nextMonth(t.year, t.month) };
    case "last_month": {
      const y = t.month === 1 ? t.year - 1 : t.year;
      const m = t.month === 1 ? 12 : t.month - 1;
      return { id, label, start: fromLocal(y, m, 1), end: fromLocal(t.year, t.month, 1) };
    }
    case "last_30_days":
      // 30 pełnych dób lokalnych, łącznie z dzisiejszą.
      return { id, label, start: localMidnight(t.year, t.month, t.day - 29), end: localMidnight(t.year, t.month, t.day + 1) };
    case "this_year":
      return { id, label, start: fromLocal(t.year, 1, 1), end: fromLocal(t.year + 1, 1, 1) };
    case "all":
      return { id, label };
  }
}

/** Północ lokalna; dzień może wyjść poza miesiąc (np. 0 albo 32) – jest normalizowany. */
function localMidnight(year: number, month: number, day: number): Date {
  const d = new Date(Date.UTC(year, month - 1, day));
  return fromLocal(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());
}

function nextMonth(year: number, month: number): Date {
  return month === 12 ? fromLocal(year + 1, 1, 1) : fromLocal(year, month + 1, 1);
}
