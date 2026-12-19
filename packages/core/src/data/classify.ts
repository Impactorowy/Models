import { segmentBy, zoneAt } from "../tariff/schedule";
import type { DistributionTariff } from "../tariff/types";
import { versionAt } from "../tariff/versions";
import type { IntervalReading, ZonedEnergy } from "./types";

export class NoTariffVersionError extends Error {
  constructor(tariffId: string, at: Date) {
    super(`Taryfa "${tariffId}" nie ma wersji obowiązującej ${at.toISOString()}`);
    this.name = "NoTariffVersionError";
  }
}

/**
 * Przypisuje odczyty do stref taryfy. Odczyt obejmujący kilka stref
 * (np. dobowy) jest dzielony proporcjonalnie do czasu i oznaczany jako szacunek.
 */
export function classifyReadings(readings: IntervalReading[], tariff: DistributionTariff): ZonedEnergy[] {
  const result: ZonedEnergy[] = [];
  const keyAt = (ms: number) => {
    const version = versionAt(tariff.versions, ms);
    if (!version) throw new NoTariffVersionError(tariff.id, new Date(ms));
    return zoneAt(version.schedule, ms);
  };

  for (const r of readings) {
    const segments = segmentBy(r.start, r.end, keyAt);
    const duration = r.end.getTime() - r.start.getTime();
    const split = segments.length > 1;
    for (const s of segments) {
      const share = (s.end.getTime() - s.start.getTime()) / duration;
      result.push({
        start: s.start,
        end: s.end,
        zone: s.key,
        importKWh: r.importKWh * share,
        exportKWh: (r.exportKWh ?? 0) * share,
        quality: split ? "estimated" : r.quality,
      });
    }
  }
  return result;
}
