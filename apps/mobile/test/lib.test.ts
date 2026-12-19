import { catalog, fromLocal, type IntervalReading, type MeterReading } from "@energy-analyzer/core";
import { describe, expect, it } from "vitest";
import { parseLocalDateTime } from "../src/lib/dateInput";
import { analyzePeriod } from "../src/lib/energy";
import { formatKWh, formatNumber, formatPln } from "../src/lib/format";
import { periodRange } from "../src/lib/periods";

describe("okresy", () => {
  const now = fromLocal(2026, 3, 15, 12);

  it("ten i poprzedni miesiąc, także przez granicę roku", () => {
    expect(periodRange("this_month", now)).toMatchObject({ start: fromLocal(2026, 3, 1), end: fromLocal(2026, 4, 1) });
    expect(periodRange("last_month", fromLocal(2026, 1, 10))).toMatchObject({ start: fromLocal(2025, 12, 1), end: fromLocal(2026, 1, 1) });
    expect(periodRange("this_month", fromLocal(2026, 12, 10))).toMatchObject({ end: fromLocal(2027, 1, 1) });
  });

  it("ostatnie 30 dni obejmuje dziś i przechodzi przez granicę miesiąca", () => {
    const p = periodRange("last_30_days", now);
    expect(p.start).toEqual(fromLocal(2026, 2, 14));
    expect(p.end).toEqual(fromLocal(2026, 3, 16));
  });
});

describe("formatowanie", () => {
  it("polskie separatory", () => {
    expect(formatNumber(1234567.891, 2)).toBe("1\u00A0234\u00A0567,89");
    expect(formatPln(-3.5)).toBe("−3,50\u00A0zł");
    expect(formatKWh(12)).toBe("12,0\u00A0kWh");
  });
});

describe("pole daty w formularzu", () => {
  it("akceptuje oba formaty i odrzuca nieistniejącą godzinę", () => {
    expect(parseLocalDateTime("05.01.2026", "13:30").value).toEqual(fromLocal(2026, 1, 5, 13, 30));
    expect(parseLocalDateTime("2026-01-05", "").value).toEqual(fromLocal(2026, 1, 5));
    expect(parseLocalDateTime("29.03.2026", "02:30").error).toContain("zmiana czasu");
    expect(parseLocalDateTime("31.02.2026", "10:00").error).toBeDefined();
  });
});

describe("analiza okresu", () => {
  const contract = catalog.buildContract("tauron-dystrybucja", "G13");
  const zones = ["peak_morning", "peak_afternoon", "offpeak"];
  const meter: MeterReading[] = [
    { at: fromLocal(2026, 1, 1), importRegisters: { peak_morning: 0, peak_afternoon: 0, offpeak: 0 } },
    { at: fromLocal(2026, 1, 11), importRegisters: { peak_morning: 10, peak_afternoon: 10, offpeak: 10 } },
  ];
  const intervals: IntervalReading[] = Array.from({ length: 48 }, (_, i) => ({
    start: new Date(fromLocal(2026, 1, 5).getTime() + i * 3_600_000),
    end: new Date(fromLocal(2026, 1, 5).getTime() + (i + 1) * 3_600_000),
    importKWh: 1,
    source: "t",
    quality: "measured",
  }));

  it("dane pomiarowe mają pierwszeństwo przed odczytami licznika", () => {
    const a = analyzePeriod(contract, intervals, meter, zones, fromLocal(2026, 1, 1), fromLocal(2026, 2, 1));
    expect(a.source).toBe("interval");
    expect(a.cost!.totalImportKWh).toBe(48);
    expect(a.hourlyProfile!.avgKWh).toEqual(new Array(24).fill(1));
    expect(a.hourlyProfile!.zones[8]).toBe("peak_morning");
    // Opłaty stałe tylko za 2 doby objęte danymi, nie za cały styczeń.
    const fixed = a.cost!.fixedNet;
    const monthly = Object.values(contract.distribution.versions[0]!.monthlyFees).reduce((x, y) => x + y, 0) +
      Object.values(contract.priceList.versions[0]!.monthlyFees).reduce((x, y) => x + y, 0);
    expect(fixed).toBeCloseTo((monthly * 2) / 31, 1);
  });

  it("bez danych pomiarowych liczy z odczytów, przyciętych do okresu", () => {
    const a = analyzePeriod(contract, [], meter, zones, fromLocal(2026, 1, 6), fromLocal(2026, 2, 1));
    expect(a.source).toBe("meter");
    // 5 z 10 dób okresu odczytów.
    expect(a.cost!.totalImportKWh).toBe(15);
  });

  it("brak danych", () => {
    expect(analyzePeriod(contract, [], meter.slice(0, 1), zones).source).toBe("none");
  });
});
