# @energy-analyzer/core

Rdzeń obliczeniowy w czystym TypeScripcie, bez zależności. Działa
w przeglądarce, Node i React Native, czyli na telefonie, bez serwera.

## Co potrafi

| Moduł | Zakres |
|---|---|
| `time` | czas polski bez `Intl`: doby 23/25 h, powtórzona godzina jesienią, 24:00 |
| `holidays` | święta ustawowe w PL (ruchome z datą Wielkanocy, Wigilia od 2025) |
| `tariff/*` | model taryf: strefy, reguły (dni, miesiące, okna), wersje w czasie, walidacja |
| `catalog` | operatorzy, sprzedawcy, szablony G11/G12/G12w/G13, **przykładowe** stawki |
| `data/*` | wspólny format odczytów, przypisanie do stref, usuwanie duplikatów, luki |
| `cost` | wycena: energia, dystrybucja, opłaty za kWh, opłaty stałe proporcjonalnie do dni, VAT |
| `compare` | porównanie tych samych danych w kilku taryfach i umowach |
| `manual/*` | ręczne odczyty licznika według stref (z walidacją), dane z faktury, weryfikacja faktury |
| `csv/*` | parser CSV, polskie liczby i daty, import według mapowania, automatyczne rozpoznawanie formatu |

## Założenia modelu

- **Dystrybucja i sprzedaż są rozdzielone.** Taryfa operatora (OSD) definiuje
  strefy i stawki sieciowe, a cennik sprzedawcy podaje ceny energii dla tych
  samych stref. `Contract` łączy jedno i drugie.
- **Wszystko w danych, nie w kodzie.** Godziny stref, sezony, święta i stawki
  to konfiguracja z wersjami (`validFrom`). Zmiana taryfy to nowa wersja wpisu.
- **Stawki netto, VAT na końcu.** Kwoty zaokrąglane do grosza dopiero w wyniku.
- **Momenty w UTC, strefy z czasu lokalnego.** Granice stref są wielokrotnością
  15 minut (sprawdza to walidacja).
- **Jakość danych jest śledzona.** Odczyt obejmujący kilka stref, np. dobowy,
  jest dzielony proporcjonalnie i oznaczony jako `estimated`, a wynik zawiera
  ostrzeżenie.

## ⚠️ Stawki w katalogu są przykładowe

Wszystkie wpisy w `src/catalog/tariffs.ts` mają status `example`. Godziny stref
w `schedules.ts` są typowe, ale **każdy operator może mieć inne**. Przed
pokazaniem wyników użytkownikom trzeba dla każdego operatora i sprzedawcy:

1. przepisać stawki i godziny z aktualnej taryfy (OSD, zatwierdzonej przez URE)
   i cennika sprzedawcy,
2. podać `source` (dokument, data) i `validFrom`,
3. zmienić `status` na `verified`.

Dopóki status nie jest `verified`, `calculateCost` dodaje ostrzeżenie do wyniku.
Użytkownik może też nadpisać ceny własnymi stawkami: `catalog.withUserPrices`.

## Przykłady

```ts
import { catalog, classifyReadings, calculateCost, compareTariffs, detectCsvMapping, importCsv } from "@energy-analyzer/core";

// 1. Plik z eBOK lub dowolny CSV: rozpoznanie formatu, potwierdzenie w kreatorze, import
const suggestion = detectCsvMapping(fileText);
const { readings, rowIssues, gaps } = importCsv(fileText, suggestion.mapping!, "csv:eksport.csv");

// 2. Koszt w obecnej umowie
const contract = catalog.buildContract("tauron-dystrybucja", "G13"); // sprzedawca z urzędu
const cost = calculateCost(classifyReadings(readings, contract.distribution), contract);

// 3. Czy inna taryfa byłaby tańsza?
const comparison = compareTariffs(readings, [
  { label: "Obecna G13", contract },
  { label: "G12w", contract: catalog.buildContract("tauron-dystrybucja", "G12w") },
  { label: "G11", contract: catalog.buildContract("tauron-dystrybucja", "G11") },
]);
```

Ręczne odczyty licznika:

```ts
import { meterReadingsToZonedEnergy, validateMeterReadings } from "@energy-analyzer/core";

const zones = ["peak_morning", "peak_afternoon", "offpeak"];
const issues = validateMeterReadings(readings, zones); // błędy i ostrzeżenia do pokazania w formularzu
const energy = meterReadingsToZonedEnergy(readings, zones);
const cost = calculateCost(energy, contract);
```

## Dodawanie formatu eksportu operatora

`csv/presets.ts` jest celowo pusty. Gotowe mapowanie dla operatora dodajemy na
podstawie prawdziwego, zanonimizowanego pliku, razem z testem. Do tego czasu
działa `detectCsvMapping` i ręczne mapowanie kolumn.

## Wydajność

Rok danych 15-minutowych (35 040 odczytów) w czterech taryfach liczy się
w Node w mniej niż 1 s.
