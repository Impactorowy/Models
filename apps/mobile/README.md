# Aplikacja mobilna (Expo)

Szkielet aplikacji na Androida, iOS i przeglądarkę, oparty na Expo SDK 58,
Expo Router i expo-sqlite. Obliczenia wykonuje `@energy-analyzer/core`,
a dane zostają na urządzeniu (local-first).

## Uruchomienie

```bash
npm install            # w katalogu głównym repozytorium
cd apps/mobile
npm start              # zeskanuj kod QR w Expo Go albo naciśnij "w" dla przeglądarki
npm run web            # od razu w przeglądarce
```

Sprawdzanie:

```bash
npm run typecheck
npm run lint           # ESLint (bezpośrednio, `expo lint` w tym monorepo nie widzi parsera TS)
npm test               # testy logiki z src/lib
```

## Ekrany

| Trasa | Plik | Zawartość |
|---|---|---|
| `/onboarding` | `src/app/onboarding.tsx` | kreator: operator, taryfa, sprzedawca, fotowoltaika |
| `/` | `src/app/(tabs)/index.tsx` | pulpit: koszt brutto, strefy, średnia doba, ostrzeżenia |
| `/data` | `src/app/(tabs)/data.tsx` | dane z plików, historia importów, odczyty licznika |
| `/compare` | `src/app/(tabs)/compare.tsx` | te same dane przeliczone w innych taryfach operatora |
| `/settings` | `src/app/(tabs)/settings.tsx` | umowa, usuwanie danych |
| `/import` | `src/app/import.tsx` | import CSV: rozpoznanie formatu, podgląd, korekta kolumn |
| `/meter-reading` | `src/app/meter-reading.tsx` | ręczny odczyt licznika według stref z walidacją |

## Struktura

```
src/
  app/         trasy Expo Router (każdy plik to ekran)
  db/          schemat SQLite z migracjami (PRAGMA user_version) i zapytania
  lib/         logika bez React Native (testowana w test/)
  state/       kontekst profilu użytkownika
  ui/          komponenty, wykresy, kolory stref
```

## Decyzje

- **Dane pomiarowe mają pierwszeństwo przed odczytami licznika.** Jeśli w okresie
  są dane z pliku, pulpit używa tylko ich, żeby nie liczyć energii dwa razy.
- **Nowy import zastępuje dane w swoim zakresie czasu.** Ponowny import
  (np. 15-minutowy zamiast godzinowego) nie dubluje zużycia.
- **Opłaty stałe tylko za okres pokryty danymi.** W bieżącym miesiącu nie
  doliczamy opłat za dni, które jeszcze nie minęły.
- **Kodowanie plików wykrywane automatycznie** (UTF-8 albo Windows-1250).

## Wersja webowa

expo-sqlite w przeglądarce potrzebuje nagłówków
`Cross-Origin-Embedder-Policy: credentialless` i `Cross-Origin-Opener-Policy: same-origin`.
Serwer deweloperski dodaje je w `metro.config.js`, a dla EAS Hosting są w `app.json`.
Inny hosting musi je wysyłać sam.

## Ograniczenia szkieletu

- Stawki w katalogu są przykładowe (patrz `packages/core/README.md`).
- Brak rozliczenia prosumenckiego (energia oddana jest tylko zapisywana).
- Daty wpisuje się jako tekst; natywny wybierak daty dojdzie później.
- Ikona i ekran startowy pochodzą z szablonu Expo.
