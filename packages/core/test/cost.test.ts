import { describe, expect, it } from "vitest";
import {
  calculateCost,
  catalog,
  classifyReadings,
  compareTariffs,
  fromLocal,
  type Contract,
  type IntervalReading,
} from "../src";

/** Prosta umowa z okrągłymi stawkami do sprawdzania rachunków. */
const contract: Contract = {
  distribution: {
    id: "test:G13",
    operatorId: "test",
    code: "G13",
    name: "Test G13",
    status: "verified",
    versions: [
      {
        validFrom: "2026-01-01",
        schedule: catalog.G13_SCHEDULE,
        variableRates: { peak_morning: 0.2, peak_afternoon: 0.3, offpeak: 0.1 },
        perKWhFees: { oze: 0.05 },
        monthlyFees: { stala: 31 },
      },
    ],
  },
  priceList: {
    id: "test:G13:p",
    sellerId: "test",
    tariffCode: "G13",
    name: "Test",
    status: "verified",
    versions: [
      { validFrom: "2026-01-01", energyRates: { peak_morning: 0.5, peak_afternoon: 0.6, offpeak: 0.3 }, monthlyFees: {} },
      { validFrom: "2026-02-01", energyRates: { peak_morning: 1, peak_afternoon: 1, offpeak: 1 }, monthlyFees: {} },
    ],
  },
  vatRate: 0.23,
};

function hourly(fromKey: [number, number, number], hours: number, kwh = 1): IntervalReading[] {
  const start = fromLocal(...fromKey).getTime();
  return Array.from({ length: hours }, (_, i) => ({
    start: new Date(start + i * 3_600_000),
    end: new Date(start + (i + 1) * 3_600_000),
    importKWh: kwh,
    source: "test",
    quality: "measured" as const,
  }));
}

describe("kalkulator kosztów", () => {
  it("wycena doby roboczej w G13 (styczeń)", () => {
    // Poniedziałek 5.01.2026, 1 kWh co godzinę: szczyt rano 6 h, popołudniu 5 h, reszta 13 h.
    const zoned = classifyReadings(hourly([2026, 1, 5], 24), contract.distribution);
    const cost = calculateCost(zoned, contract);
    const byZone = Object.fromEntries(cost.byZone.map((z) => [z.zone, z]));
    expect(byZone.peak_morning!.importKWh).toBe(6);
    expect(byZone.peak_afternoon!.importKWh).toBe(5);
    expect(byZone.offpeak!.importKWh).toBe(13);

    // Zmienne: 6*(0.5+0.2+0.05) + 5*(0.6+0.3+0.05) + 13*(0.3+0.1+0.05) = 4.5 + 4.75 + 5.85 = 15.10
    expect(cost.variableNet).toBe(15.1);
    // Stała 31 zł/mies., styczeń ma 31 dni → 1 zł za dobę.
    expect(cost.fixedFees.stala).toBe(1);
    expect(cost.net).toBe(16.1);
    expect(cost.gross).toBe(19.8);
    expect(cost.warnings).toEqual([]);
  });

  it("zmiana cennika w trakcie okresu", () => {
    // 31.01 i 1.02 – nowy cennik od lutego (1 zł/kWh).
    const zoned = classifyReadings(hourly([2026, 1, 31], 48), contract.distribution);
    const cost = calculateCost(zoned, contract);
    // 31.01 to sobota: 24 kWh offpeak po 0.3; 1.02 to niedziela: 24 kWh offpeak po 1.0.
    const energy = cost.byZone.reduce((s, z) => s + z.energyNet, 0);
    expect(energy).toBeCloseTo(24 * 0.3 + 24 * 1, 2);
    // Opłata stała: 1/31 stycznia + 1/28 lutego.
    expect(cost.fixedFees.stala).toBeCloseTo(31 / 31 + 31 / 28, 2);
  });

  it("odczyt dobowy dzielony między strefy jest oznaczony jako szacunek", () => {
    const daily: IntervalReading[] = [
      { start: fromLocal(2026, 1, 5), end: fromLocal(2026, 1, 6), importKWh: 24, source: "t", quality: "measured" },
    ];
    const zoned = classifyReadings(daily, contract.distribution);
    expect(zoned.every((z) => z.quality === "estimated")).toBe(true);
    const cost = calculateCost(zoned, contract);
    expect(cost.totalImportKWh).toBe(24);
    expect(cost.estimatedShare).toBe(1);
    expect(cost.warnings.join(" ")).toContain("szacunkowo");
  });

  it("ostrzega o niezweryfikowanych stawkach z katalogu", () => {
    const c = catalog.buildContract("tauron-dystrybucja", "G13");
    const cost = calculateCost(classifyReadings(hourly([2026, 1, 5], 24), c.distribution), c);
    expect(cost.warnings.length).toBeGreaterThanOrEqual(2);
  });
});

describe("porównanie taryf", () => {
  it("dla zużycia wyłącznie w nocy G12 i G13 są tańsze od G11", () => {
    // Tydzień, tylko godziny 23:00–05:00 po 2 kWh.
    const readings = hourly([2026, 1, 5], 24 * 7, 0).map((r) => {
      const h = (r.start.getTime() - fromLocal(2026, 1, 5).getTime()) / 3_600_000 % 24;
      return { ...r, importKWh: h >= 23 || h < 5 ? 2 : 0 };
    });
    const op = "tauron-dystrybucja";
    const result = compareTariffs(readings, [
      { label: "G11", contract: catalog.buildContract(op, "G11") },
      { label: "G12", contract: catalog.buildContract(op, "G12") },
      { label: "G13", contract: catalog.buildContract(op, "G13") },
    ]);
    expect(result.exact).toBe(true);
    expect(result.results.at(-1)!.label).toBe("G11");
    expect(result.results[0]!.diffVsFirstGross).toBeLessThan(0);
  });
});

describe("przypadki brzegowe", () => {
  it("porównanie bez odczytów", () => {
    const r = compareTariffs([], [{ label: "G11", contract: catalog.buildContract("tauron-dystrybucja", "G11") }]);
    expect(r.results).toEqual([]);
    expect(r.warnings).toHaveLength(1);
  });
});

describe("ostrzeżenia o stawkach", () => {
  it("po polsku dla katalogu, bez ostrzeżenia dla stawek użytkownika", () => {
    const base = catalog.buildContract("tauron-dystrybucja", "G11");
    const zoned = classifyReadings(hourly([2026, 1, 5], 24), base.distribution);
    expect(calculateCost(zoned, base).warnings.join(" ")).toContain("wartości przykładowe");

    const userPrices = catalog.withUserPrices(base.priceList, { validFrom: "2026-01-01", energyRates: { all: 0.5 }, monthlyFees: {} });
    const warnings = calculateCost(zoned, { ...base, priceList: userPrices }).warnings;
    expect(warnings).toHaveLength(1); // zostaje tylko ostrzeżenie o dystrybucji
    expect(warnings[0]).toContain("Stawki dystrybucyjne");
  });
});
