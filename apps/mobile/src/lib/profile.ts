import { catalog, type Contract, type TariffCode } from "@energy-analyzer/core";

/** Ustawienia gospodarstwa wybrane w kreatorze startowym. */
export interface Profile {
  operatorId: string;
  tariffCode: TariffCode;
  sellerId: string;
  hasPV: boolean;
  vatRate: number;
}

export function contractFor(profile: Profile, code: TariffCode = profile.tariffCode): Contract {
  return catalog.buildContract(profile.operatorId, code, profile.sellerId, profile.vatRate);
}

/** Strefy bieżącej taryfy (z najnowszej wersji), np. do formularza odczytu licznika. */
export function zonesFor(profile: Profile) {
  const versions = contractFor(profile).distribution.versions;
  const latest = [...versions].sort((a, b) => b.validFrom.localeCompare(a.validFrom))[0]!;
  return latest.schedule.zones;
}

export function operatorName(id: string): string {
  return catalog.operators.find((o) => o.id === id)?.name ?? id;
}

export function sellerName(id: string): string {
  return catalog.sellers.find((s) => s.id === id)?.name ?? id;
}
