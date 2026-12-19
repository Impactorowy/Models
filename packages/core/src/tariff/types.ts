/**
 * Model taryf. Rachunek za prąd ma dwie niezależne części:
 *  - dystrybucja (operator sieci, OSD): strefy czasowe, stawki sieciowe,
 *  - sprzedaż (sprzedawca): cena energii w każdej strefie, opłata handlowa.
 * Strefy definiuje taryfa dystrybucyjna; cennik sprzedawcy podaje ceny
 * dla tych samych identyfikatorów stref.
 *
 * Wszystkie stawki są NETTO, w zł (za kWh albo za miesiąc).
 */

export type ZoneId = string;
export type TariffCode = "G11" | "G12" | "G12w" | "G12as" | "G13" | (string & {});

/** Rodzaj doby. Święto ma pierwszeństwo przed dniem tygodnia. */
export type DayType = "workday" | "saturday" | "sunday" | "holiday";

/**
 * Okno czasowe w czasie lokalnym, "HH:MM". Koniec nie wchodzi w zakres,
 * "24:00" oznacza koniec doby. Gdy from > to, okno przechodzi przez północ.
 * Granice muszą być wielokrotnością 15 minut.
 */
export interface TimeWindow {
  from: string;
  to: string;
}

export interface ZoneDef {
  id: ZoneId;
  name: string;
  /** Rejestr licznika poboru (OBIS), np. "1.8.1". Tylko podpowiedź dla użytkownika. */
  importRegister?: string;
  /** Rejestr licznika oddania (OBIS), np. "2.8.1". */
  exportRegister?: string;
}

/**
 * Reguła przypisania czasu do strefy. Reguły sprawdza się po kolei,
 * wygrywa pierwsza pasująca; brak dopasowania oznacza strefę domyślną.
 */
export interface ZoneRule {
  zone: ZoneId;
  windows: TimeWindow[];
  /** Rodzaje dób, w których reguła działa; brak = każda doba. */
  days?: DayType[];
  /** Miesiące 1–12, w których reguła działa; brak = cały rok. */
  months?: number[];
}

export interface ZoneSchedule {
  zones: ZoneDef[];
  rules: ZoneRule[];
  defaultZone: ZoneId;
  /** Kalendarz świąt: "PL" = dni ustawowo wolne w Polsce. */
  holidayCalendar: "PL" | "none";
}

/** Status wpisu w katalogu. Wyniki z wpisów innych niż "verified" są oznaczane ostrzeżeniem. */
export type CatalogStatus = "verified" | "unverified" | "example" | "user";

export interface DistributionTariffVersion {
  /** Data obowiązywania od (czas lokalny), "YYYY-MM-DD". */
  validFrom: string;
  schedule: ZoneSchedule;
  /** Składnik zmienny stawki sieciowej dla każdej strefy, zł/kWh. */
  variableRates: Record<ZoneId, number>;
  /** Opłaty za kWh niezależne od strefy (jakościowa, OZE, kogeneracyjna…), zł/kWh. */
  perKWhFees: Record<string, number>;
  /** Opłaty miesięczne (stała sieciowa, abonamentowa, mocowa…), zł/mies. */
  monthlyFees: Record<string, number>;
}

export interface DistributionTariff {
  id: string;
  operatorId: string;
  code: TariffCode;
  name: string;
  status: CatalogStatus;
  /** Skąd pochodzą dane (np. numer i data taryfy zatwierdzonej przez URE). */
  source?: string;
  versions: DistributionTariffVersion[];
}

export interface PriceListVersion {
  validFrom: string;
  /** Cena energii czynnej dla każdej strefy, zł/kWh. */
  energyRates: Record<ZoneId, number>;
  /** Opłaty miesięczne sprzedawcy (np. handlowa), zł/mies. */
  monthlyFees: Record<string, number>;
}

export interface PriceList {
  id: string;
  sellerId: string;
  tariffCode: TariffCode;
  name: string;
  status: CatalogStatus;
  source?: string;
  versions: PriceListVersion[];
}

export interface Contract {
  distribution: DistributionTariff;
  priceList: PriceList;
  /** Stawka VAT, np. 0.23. */
  vatRate: number;
}

export interface Operator {
  id: string;
  name: string;
}

export interface Seller {
  id: string;
  name: string;
}
