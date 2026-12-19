import { describe, expect, it } from "vitest";
import { catalog, fromLocal, segmentBy, validateDistributionTariff, validateSchedule, zoneAt } from "../src";

const at = (y: number, m: number, d: number, h: number, min = 0) => fromLocal(y, m, d, h, min);

describe("strefy G13", () => {
  const s = catalog.G13_SCHEDULE;

  it("dzień roboczy zimą", () => {
    expect(zoneAt(s, at(2026, 1, 5, 6, 45))).toBe("offpeak");
    expect(zoneAt(s, at(2026, 1, 5, 7))).toBe("peak_morning");
    expect(zoneAt(s, at(2026, 1, 5, 12, 59))).toBe("peak_morning");
    expect(zoneAt(s, at(2026, 1, 5, 13))).toBe("offpeak");
    expect(zoneAt(s, at(2026, 1, 5, 16))).toBe("peak_afternoon");
    expect(zoneAt(s, at(2026, 1, 5, 21))).toBe("offpeak");
  });

  it("dzień roboczy latem – szczyt popołudniowy przesunięty", () => {
    expect(zoneAt(s, at(2026, 7, 15, 17))).toBe("offpeak");
    expect(zoneAt(s, at(2026, 7, 15, 19))).toBe("peak_afternoon");
    expect(zoneAt(s, at(2026, 7, 15, 21, 45))).toBe("peak_afternoon");
    expect(zoneAt(s, at(2026, 7, 15, 22))).toBe("offpeak");
  });

  it("weekendy i święta w całości pozaszczytowe", () => {
    expect(zoneAt(s, at(2026, 1, 10, 8))).toBe("offpeak"); // sobota
    expect(zoneAt(s, at(2026, 11, 11, 8))).toBe("offpeak"); // środa, święto
    expect(zoneAt(s, at(2026, 12, 24, 17))).toBe("offpeak"); // Wigilia (czwartek)
    expect(zoneAt(s, at(2026, 6, 4, 8))).toBe("offpeak"); // Boże Ciało
  });
});

describe("strefy G12 / G12w", () => {
  it("G12: noc i przerwa popołudniowa tańsze, weekend jak dzień roboczy", () => {
    const s = catalog.G12_SCHEDULE;
    expect(zoneAt(s, at(2026, 1, 5, 23))).toBe("offpeak");
    expect(zoneAt(s, at(2026, 1, 5, 5))).toBe("offpeak");
    expect(zoneAt(s, at(2026, 1, 5, 14))).toBe("offpeak");
    expect(zoneAt(s, at(2026, 1, 5, 10))).toBe("peak");
    expect(zoneAt(s, at(2026, 1, 10, 10))).toBe("peak");
  });

  it("G12w: weekend tańszy cały dzień", () => {
    expect(zoneAt(catalog.G12W_SCHEDULE, at(2026, 1, 10, 10))).toBe("offpeak");
    expect(zoneAt(catalog.G12W_SCHEDULE, at(2026, 1, 5, 10))).toBe("peak");
  });
});

describe("segmentacja", () => {
  it("dzieli dobę roboczą G13 na odcinki stref", () => {
    const s = catalog.G13_SCHEDULE;
    const segs = segmentBy(at(2026, 1, 5, 0), at(2026, 1, 6, 0), (ms) => zoneAt(s, ms));
    expect(segs.map((x) => x.key)).toEqual(["offpeak", "peak_morning", "offpeak", "peak_afternoon", "offpeak"]);
    expect(segs[1]!.start.getTime()).toBe(at(2026, 1, 5, 7).getTime());
  });
});

describe("walidacja", () => {
  it("katalog jest poprawny", () => {
    for (const t of catalog.distributionTariffs) expect(validateDistributionTariff(t)).toEqual([]);
  });

  it("wykrywa błędy w taryfie własnej użytkownika", () => {
    const issues = validateSchedule({
      zones: [{ id: "a", name: "A" }],
      rules: [{ zone: "b", windows: [{ from: "07:10", to: "25:00" }], months: [13] }],
      defaultZone: "a",
      holidayCalendar: "PL",
    });
    const messages = issues.map((i) => i.message).join(" | ");
    expect(messages).toContain('nieznana strefa "b"');
    expect(messages).toContain("15 minut");
    expect(messages).toContain("poza zakresem");
  });
});
