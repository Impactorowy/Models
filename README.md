# Analizator zużycia energii

Aplikacja do analizy zużycia i kosztów prądu w domu, przygotowana pod taryfy
wielostrefowe (G11, G12, G12w, G13) i dane godzinowe lub 15-minutowe.
Działa z różnymi operatorami sieci i sprzedawcami oraz z danymi z różnych
źródeł: plików z eBOK, dowolnych CSV, a także danych wpisywanych ręcznie
(odczyty licznika, faktury).

## Struktura

```
packages/
  core/      rdzeń w TypeScripcie: taryfy, strefy, koszty, import danych (bez zależności)
apps/
  mobile/    aplikacja Expo (Android, iOS, przeglądarka), dane lokalnie w SQLite
```

## Uruchomienie

```bash
npm install
npm start         # aplikacja (Expo Go na telefonie albo "w" dla przeglądarki)
npm test          # testy wszystkich pakietów
npm run typecheck
npm run lint
```

Szczegóły: [rdzeń](packages/core/README.md), [aplikacja](apps/mobile/README.md).
