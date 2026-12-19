import { describe, expect, it } from "vitest";
import { clipZonedEnergy, fromLocal, type ZonedEnergy } from "../src";

describe("przycinanie do okresu", () => {
  const week: ZonedEnergy = {
    start: fromLocal(2026, 10, 28),
    end: fromLocal(2026, 11, 4),
    zone: "offpeak",
    importKWh: 70,
    exportKWh: 7,
    quality: "manual",
  };

  it("dzieli wpis proporcjonalnie do czasu i oznacza jako szacunek", () => {
    const [nov] = clipZonedEnergy([week], fromLocal(2026, 11, 1), fromLocal(2026, 12, 1));
    // 1–4.11 to 3 z 7 dób (zmiana czasu 25.10 jest wcześniej, więc doby są równe)
    expect(nov!.importKWh).toBeCloseTo(30, 6);
    expect(nov!.exportKWh).toBeCloseTo(3, 6);
    expect(nov!.quality).toBe("estimated");
    expect(nov!.start.getTime()).toBe(fromLocal(2026, 11, 1).getTime());
  });

  it("wpis w całości w okresie zostaje bez zmian, poza okresem znika", () => {
    expect(clipZonedEnergy([week], fromLocal(2026, 10, 1), fromLocal(2026, 12, 1))).toEqual([week]);
    expect(clipZonedEnergy([week], fromLocal(2026, 12, 1), fromLocal(2027, 1, 1))).toEqual([]);
  });
});
