import { describe, expect, it } from "vitest";
import { easterSunday, fromLocal, hoursInLocalDay, isAmbiguousLocal, isPolishHoliday, toLocal, NonexistentLocalTimeError } from "../src";

describe("czas polski", () => {
  it("zimą UTC+1, latem UTC+2", () => {
    expect(fromLocal(2026, 1, 5, 12).toISOString()).toBe("2026-01-05T11:00:00.000Z");
    expect(fromLocal(2026, 7, 15, 12).toISOString()).toBe("2026-07-15T10:00:00.000Z");
  });

  it("doby przy zmianie czasu mają 23 i 25 godzin", () => {
    expect(hoursInLocalDay("2026-03-29")).toBe(23);
    expect(hoursInLocalDay("2026-10-25")).toBe(25);
    expect(hoursInLocalDay("2026-01-05")).toBe(24);
  });

  it("godzina 02:30 nie istnieje wiosną", () => {
    expect(() => fromLocal(2026, 3, 29, 2, 30)).toThrow(NonexistentLocalTimeError);
  });

  it("godzina 02:30 powtarza się jesienią – fold wybiera wystąpienie", () => {
    expect(isAmbiguousLocal(2026, 10, 25, 2, 30)).toBe(true);
    const first = fromLocal(2026, 10, 25, 2, 30, { fold: 0 });
    const second = fromLocal(2026, 10, 25, 2, 30, { fold: 1 });
    expect(second.getTime() - first.getTime()).toBe(3_600_000);
    expect(toLocal(first).hour).toBe(2);
    expect(toLocal(second).hour).toBe(2);
  });

  it("24:00 to północ dnia następnego", () => {
    expect(fromLocal(2026, 1, 5, 24).getTime()).toBe(fromLocal(2026, 1, 6, 0).getTime());
  });
});

describe("święta", () => {
  it("Wielkanoc", () => {
    expect(easterSunday(2026)).toEqual({ month: 4, day: 5 });
    expect(easterSunday(2027)).toEqual({ month: 3, day: 28 });
  });

  it("święta stałe i ruchome", () => {
    expect(isPolishHoliday("2026-11-11")).toBe(true);
    expect(isPolishHoliday("2026-06-04")).toBe(true); // Boże Ciało
    expect(isPolishHoliday("2026-04-06")).toBe(true); // Poniedziałek Wielkanocny
    expect(isPolishHoliday("2026-11-12")).toBe(false);
  });

  it("Wigilia jest dniem wolnym od 2025 r.", () => {
    expect(isPolishHoliday("2024-12-24")).toBe(false);
    expect(isPolishHoliday("2026-12-24")).toBe(true);
  });
});
