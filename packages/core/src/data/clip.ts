import type { ZonedEnergy } from "./types";

/**
 * Przycina energię do okresu [start, end). Wpis wystający poza okres
 * (np. odczyt licznika z 28.10–4.11 przy widoku listopada) jest skracany
 * proporcjonalnie do czasu i oznaczany jako szacunek.
 */
export function clipZonedEnergy(energy: ZonedEnergy[], start: Date, end: Date): ZonedEnergy[] {
  const s = start.getTime();
  const e = end.getTime();
  const out: ZonedEnergy[] = [];
  for (const item of energy) {
    const a = item.start.getTime();
    const b = item.end.getTime();
    const from = Math.max(a, s);
    const to = Math.min(b, e);
    if (to <= from) continue;
    if (from === a && to === b) {
      out.push(item);
      continue;
    }
    const share = (to - from) / (b - a);
    out.push({
      ...item,
      start: new Date(from),
      end: new Date(to),
      importKWh: item.importKWh * share,
      exportKWh: item.exportKWh * share,
      quality: "estimated",
    });
  }
  return out;
}
