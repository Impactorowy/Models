import type { Contract, DistributionTariff, PriceList, PriceListVersion, TariffCode } from "../tariff/types";
import { defaultSellerByOperator, operators, sellers } from "./entities";
import { distributionTariffs, priceLists } from "./tariffs";

export { operators, sellers, defaultSellerByOperator, distributionTariffs, priceLists };
export * from "./schedules";

export const DEFAULT_VAT_RATE = 0.23;

export function availableTariffCodes(operatorId: string): TariffCode[] {
  return distributionTariffs.filter((t) => t.operatorId === operatorId).map((t) => t.code);
}

export function findDistributionTariff(operatorId: string, code: TariffCode): DistributionTariff | undefined {
  return distributionTariffs.find((t) => t.operatorId === operatorId && t.code === code);
}

export function findPriceLists(filter: { sellerId?: string; code?: TariffCode } = {}): PriceList[] {
  return priceLists.filter(
    (p) => (!filter.sellerId || p.sellerId === filter.sellerId) && (!filter.code || p.tariffCode === filter.code),
  );
}

/**
 * Składa umowę z katalogu. Bez sprzedawcy przyjmuje sprzedawcę z urzędu
 * dla obszaru operatora (typowa umowa kompleksowa).
 */
export function buildContract(operatorId: string, code: TariffCode, sellerId?: string, vatRate = DEFAULT_VAT_RATE): Contract {
  const distribution = findDistributionTariff(operatorId, code);
  if (!distribution) throw new Error(`Brak taryfy ${code} operatora ${operatorId} w katalogu`);
  const seller = sellerId ?? defaultSellerByOperator[operatorId];
  const priceList = findPriceLists({ sellerId: seller, code })[0];
  if (!priceList) throw new Error(`Brak cennika ${code} sprzedawcy ${seller} w katalogu`);
  return { distribution, priceList, vatRate };
}

/**
 * Własna wersja cennika użytkownika (np. stawki przepisane z faktury lub umowy
 * promocyjnej). Zwraca kopię ze statusem "user"; wersja nadpisuje katalog od validFrom.
 */
export function withUserPrices(base: PriceList, version: PriceListVersion, name?: string): PriceList {
  return {
    ...base,
    id: `${base.id}:user`,
    name: name ?? `${base.name} (moje stawki)`,
    status: "user",
    versions: [...base.versions.filter((v) => v.validFrom !== version.validFrom), version],
  };
}
