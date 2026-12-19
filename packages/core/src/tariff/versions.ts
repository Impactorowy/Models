import { toLocal } from "../time";

/** Wybiera wersję obowiązującą w danym momencie (największe validFrom ≤ data lokalna). */
export function versionAt<V extends { validFrom: string }>(versions: V[], instant: Date | number): V | undefined {
  const key = toLocal(instant).dateKey;
  return versionForDateKey(versions, key);
}

export function versionForDateKey<V extends { validFrom: string }>(versions: V[], key: string): V | undefined {
  let best: V | undefined;
  for (const v of versions) {
    if (v.validFrom <= key && (!best || v.validFrom > best.validFrom)) best = v;
  }
  return best;
}
