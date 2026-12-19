import { describe, expect, it } from "vitest";
import {
  calculateCost,
  checkInvoice,
  fromLocal,
  meterReadingsToZonedEnergy,
  validateMeterReadings,
  type Contract,
  type MeterReading,
} from "../src";
import { catalog } from "../src";

const zones = ["peak_morning", "peak_afternoon", "offpeak"];
const reading = (d: number, pm: number, pa: number, op: number): MeterReading => ({
  at: fromLocal(2026, 11, d),
  importRegisters: { peak_morning: pm, peak_afternoon: pa, offpeak: op },
});

describe("ręczne odczyty licznika", () => {
  it("liczy zużycie w strefach z różnic stanów", () => {
    const energy = meterReadingsToZonedEnergy([reading(1, 1000, 500, 3000), reading(8, 1020, 530, 3080)], zones);
    expect(Object.fromEntries(energy.map((e) => [e.zone, e.importKWh]))).toEqual({
      peak_morning: 20,
      peak_afternoon: 30,
      offpeak: 80,
    });
    expect(energy.every((e) => e.quality === "manual")).toBe(true);
  });

  it("wykrywa zmniejszenie stanu licznika i braki", () => {
    const issues = validateMeterReadings(
      [reading(1, 1000, 500, 3000), { at: fromLocal(2026, 11, 8), importRegisters: { peak_morning: 990, offpeak: 3100 } }],
      zones,
    );
    const codes = issues.map((i) => i.code);
    expect(codes).toContain("register_decreased");
    expect(codes).toContain("missing_zone");
  });

  it("ostrzega o podejrzanym skoku zużycia", () => {
    const issues = validateMeterReadings(
      [reading(1, 0, 0, 0), reading(8, 7, 7, 7), reading(15, 14, 14, 14), reading(22, 21, 21, 21), reading(29, 121, 121, 121)],
      zones,
    );
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ code: "suspicious_jump", severity: "warning", index: 4 });
  });

  it("pomija okres z wymianą licznika", () => {
    const energy = meterReadingsToZonedEnergy(
      [reading(1, 1000, 500, 3000), { ...reading(8, 5, 5, 5), meterReplaced: true }, reading(15, 25, 15, 45)],
      zones,
    );
    expect(energy.reduce((s, e) => s + e.importKWh, 0)).toBe(20 + 10 + 40);
  });

  it("odczyty licznika można od razu wycenić", () => {
    const energy = meterReadingsToZonedEnergy([reading(1, 1000, 500, 3000), reading(8, 1020, 530, 3080)], zones);
    const cost = calculateCost(energy, catalog.buildContract("pge-dystrybucja", "G13"));
    expect(cost.totalImportKWh).toBe(130);
    expect(cost.gross).toBeGreaterThan(0);
  });
});

describe("weryfikacja faktury", () => {
  it("porównuje kwotę z faktury z wyliczeniem", () => {
    const contract: Contract = catalog.buildContract("enea-operator", "G11");
    const entry = {
      periodStart: fromLocal(2026, 11, 1),
      periodEnd: fromLocal(2026, 12, 1),
      importKWhByZone: { all: 200 },
    };
    const expected = checkInvoice(entry, contract).calculated.gross;
    expect(checkInvoice({ ...entry, grossAmount: expected + 0.5 }, contract).matches).toBe(true);
    const off = checkInvoice({ ...entry, grossAmount: expected + 40 }, contract);
    expect(off.matches).toBe(false);
    expect(off.differenceGross).toBeCloseTo(40, 2);
  });
});

describe("komunikaty walidacji", () => {
  it("używają nazw stref, gdy są podane", () => {
    const issues = validateMeterReadings([reading(1, 1000, 500, 3000), reading(8, 990, 510, 3010)], zones, {
      zoneNames: { peak_morning: "Szczyt przedpołudniowy" },
    });
    expect(issues[0]!.message).toContain("„Szczyt przedpołudniowy” zmalał (1000 → 990)");
  });
});
