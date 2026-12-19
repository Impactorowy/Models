import type { DistributionTariff, PriceList, TariffCode, ZoneSchedule } from "../tariff/types";
import { operators, sellers } from "./entities";
import { G11_SCHEDULE, G12W_SCHEDULE, G12_SCHEDULE, G13_SCHEDULE } from "./schedules";

/**
 * UWAGA: wszystkie stawki poniżej są PRZYKŁADOWE (status "example").
 * Służą do uruchomienia aplikacji i testów. Przed użyciem w wynikach
 * dla użytkownika trzeba je zastąpić stawkami z aktualnych taryf
 * operatorów i cenników sprzedawców (z datą obowiązywania i źródłem)
 * i zmienić status na "verified".
 */
const EXAMPLE_SOURCE = "Wartości przykładowe – do zastąpienia stawkami z aktualnej taryfy lub cennika.";
const EXAMPLE_VALID_FROM = "2020-01-01";

interface Template {
  code: TariffCode;
  name: string;
  schedule: ZoneSchedule;
  distribution: Record<string, number>;
  energy: Record<string, number>;
}

const templates: Template[] = [
  { code: "G11", name: "G11 (jednostrefowa)", schedule: G11_SCHEDULE, distribution: { all: 0.3 }, energy: { all: 0.62 } },
  {
    code: "G12",
    name: "G12 (dwustrefowa)",
    schedule: G12_SCHEDULE,
    distribution: { peak: 0.33, offpeak: 0.09 },
    energy: { peak: 0.72, offpeak: 0.42 },
  },
  {
    code: "G12w",
    name: "G12w (dwustrefowa z weekendem)",
    schedule: G12W_SCHEDULE,
    distribution: { peak: 0.36, offpeak: 0.09 },
    energy: { peak: 0.75, offpeak: 0.45 },
  },
  {
    code: "G13",
    name: "G13 (trójstrefowa)",
    schedule: G13_SCHEDULE,
    distribution: { peak_morning: 0.28, peak_afternoon: 0.4, offpeak: 0.08 },
    energy: { peak_morning: 0.68, peak_afternoon: 0.95, offpeak: 0.45 },
  },
];

const PER_KWH_FEES = { jakosciowa: 0.0314, oze: 0.0035, kogeneracyjna: 0.003 };
const DISTRIBUTION_MONTHLY = { stala_sieciowa: 11.0, przejsciowa: 0.33, abonamentowa: 0.75, mocowa: 10.46 };
const SELLER_MONTHLY = { handlowa: 9.99 };

export const distributionTariffs: DistributionTariff[] = operators.flatMap((op) =>
  templates.map((t) => ({
    id: `${op.id}:${t.code}`,
    operatorId: op.id,
    code: t.code,
    name: `${op.name} – ${t.name}`,
    status: "example" as const,
    source: EXAMPLE_SOURCE,
    versions: [
      {
        validFrom: EXAMPLE_VALID_FROM,
        schedule: t.schedule,
        variableRates: t.distribution,
        perKWhFees: PER_KWH_FEES,
        monthlyFees: DISTRIBUTION_MONTHLY,
      },
    ],
  })),
);

export const priceLists: PriceList[] = sellers.flatMap((s) =>
  templates.map((t) => ({
    id: `${s.id}:${t.code}:standard`,
    sellerId: s.id,
    tariffCode: t.code,
    name: `${s.name} – cennik ${t.code}`,
    status: "example" as const,
    source: EXAMPLE_SOURCE,
    versions: [{ validFrom: EXAMPLE_VALID_FROM, energyRates: t.energy, monthlyFees: SELLER_MONTHLY }],
  })),
);
