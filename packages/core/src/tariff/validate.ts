import { parseHHMM } from "./schedule";
import type { Contract, DistributionTariff, PriceList, ZoneSchedule } from "./types";

export interface ValidationIssue {
  path: string;
  message: string;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_TYPES = new Set(["workday", "saturday", "sunday", "holiday"]);

function checkNumberMap(
  issues: ValidationIssue[],
  path: string,
  map: Record<string, number> | undefined,
  requiredKeys: string[] = [],
) {
  if (!map || typeof map !== "object") {
    issues.push({ path, message: "brak wymaganej mapy stawek" });
    return;
  }
  for (const key of requiredKeys) {
    if (!(key in map)) issues.push({ path: `${path}.${key}`, message: "brak stawki dla strefy" });
  }
  for (const [key, value] of Object.entries(map)) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
      issues.push({ path: `${path}.${key}`, message: "stawka musi być nieujemną liczbą" });
    }
  }
}

function checkVersions(issues: ValidationIssue[], path: string, versions: { validFrom: string }[] | undefined) {
  if (!Array.isArray(versions) || versions.length === 0) {
    issues.push({ path, message: "wymagana co najmniej jedna wersja" });
    return;
  }
  const seen = new Set<string>();
  versions.forEach((v, i) => {
    if (!DATE_RE.test(v.validFrom ?? "")) issues.push({ path: `${path}[${i}].validFrom`, message: "oczekiwano YYYY-MM-DD" });
    if (seen.has(v.validFrom)) issues.push({ path: `${path}[${i}].validFrom`, message: "zduplikowana data wersji" });
    seen.add(v.validFrom);
  });
}

export function validateSchedule(schedule: ZoneSchedule, path = "schedule"): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const zoneIds = new Set(schedule.zones?.map((z) => z.id) ?? []);
  if (zoneIds.size === 0) issues.push({ path: `${path}.zones`, message: "wymagana co najmniej jedna strefa" });
  if (zoneIds.size !== (schedule.zones?.length ?? 0)) issues.push({ path: `${path}.zones`, message: "zduplikowany identyfikator strefy" });
  if (!zoneIds.has(schedule.defaultZone)) issues.push({ path: `${path}.defaultZone`, message: `nieznana strefa "${schedule.defaultZone}"` });

  (schedule.rules ?? []).forEach((rule, i) => {
    const rp = `${path}.rules[${i}]`;
    if (!zoneIds.has(rule.zone)) issues.push({ path: `${rp}.zone`, message: `nieznana strefa "${rule.zone}"` });
    rule.days?.forEach((d) => {
      if (!DAY_TYPES.has(d)) issues.push({ path: `${rp}.days`, message: `nieznany rodzaj doby "${d}"` });
    });
    rule.months?.forEach((m) => {
      if (!Number.isInteger(m) || m < 1 || m > 12) issues.push({ path: `${rp}.months`, message: `miesiąc poza zakresem: ${m}` });
    });
    if (!rule.windows?.length) issues.push({ path: `${rp}.windows`, message: "reguła bez okien czasowych" });
    rule.windows?.forEach((w, j) => {
      for (const field of ["from", "to"] as const) {
        try {
          const minutes = parseHHMM(w[field]);
          if (minutes % 15 !== 0) {
            issues.push({ path: `${rp}.windows[${j}].${field}`, message: "granica strefy musi być wielokrotnością 15 minut" });
          }
        } catch (e) {
          issues.push({ path: `${rp}.windows[${j}].${field}`, message: (e as Error).message });
        }
      }
    });
  });
  return issues;
}

export function validateDistributionTariff(t: DistributionTariff): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!t.id) issues.push({ path: "id", message: "brak identyfikatora" });
  checkVersions(issues, "versions", t.versions);
  (t.versions ?? []).forEach((v, i) => {
    const vp = `versions[${i}]`;
    issues.push(...validateSchedule(v.schedule, `${vp}.schedule`));
    const zoneIds = v.schedule?.zones?.map((z) => z.id) ?? [];
    checkNumberMap(issues, `${vp}.variableRates`, v.variableRates, zoneIds);
    checkNumberMap(issues, `${vp}.perKWhFees`, v.perKWhFees);
    checkNumberMap(issues, `${vp}.monthlyFees`, v.monthlyFees);
  });
  return issues;
}

export function validatePriceList(p: PriceList): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (!p.id) issues.push({ path: "id", message: "brak identyfikatora" });
  checkVersions(issues, "versions", p.versions);
  (p.versions ?? []).forEach((v, i) => {
    checkNumberMap(issues, `versions[${i}].energyRates`, v.energyRates);
    checkNumberMap(issues, `versions[${i}].monthlyFees`, v.monthlyFees);
  });
  return issues;
}

/** Sprawdza taryfę, cennik i ich zgodność (ten sam kod taryfy, ceny dla wszystkich stref). */
export function validateContract(c: Contract): ValidationIssue[] {
  const issues = [
    ...validateDistributionTariff(c.distribution).map((i) => ({ ...i, path: `distribution.${i.path}` })),
    ...validatePriceList(c.priceList).map((i) => ({ ...i, path: `priceList.${i.path}` })),
  ];
  if (c.distribution.code !== c.priceList.tariffCode) {
    issues.push({
      path: "priceList.tariffCode",
      message: `cennik dotyczy taryfy ${c.priceList.tariffCode}, a dystrybucja ${c.distribution.code}`,
    });
  }
  if (!(c.vatRate >= 0 && c.vatRate < 1)) issues.push({ path: "vatRate", message: "VAT podaje się jako ułamek, np. 0.23" });

  const allZones = new Set(c.distribution.versions.flatMap((v) => v.schedule.zones.map((z) => z.id)));
  c.priceList.versions.forEach((v, i) => {
    for (const zone of allZones) {
      if (!(zone in v.energyRates)) {
        issues.push({ path: `priceList.versions[${i}].energyRates.${zone}`, message: "brak ceny energii dla strefy" });
      }
    }
  });
  return issues;
}
