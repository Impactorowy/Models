import { useFocusEffect, router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { loadIntervals, loadMeterReadings } from "../../db/repo";
import { analyzePeriod, type PeriodAnalysis } from "../../lib/energy";
import { formatDate, formatKWh, formatNumber, formatPln } from "../../lib/format";
import { PERIOD_LABELS, periodRange, type PeriodId } from "../../lib/periods";
import { contractFor, zonesFor } from "../../lib/profile";
import { useRequiredProfile } from "../../state/ProfileContext";
import { HourlyChart, ZoneBreakdown } from "../../ui/charts";
import { Body, Button, Card, ChipGroup, Heading, Notice, Row, Screen, Stat } from "../../ui/components";

const PERIODS: PeriodId[] = ["this_month", "last_month", "last_30_days", "this_year", "all"];

const SOURCE_LABELS = {
  interval: "na podstawie danych pomiarowych z pliku",
  meter: "na podstawie ręcznych odczytów licznika",
  none: "",
};

export default function Dashboard() {
  const db = useSQLiteContext();
  const profile = useRequiredProfile();
  const contract = useMemo(() => contractFor(profile), [profile]);
  const zones = useMemo(() => zonesFor(profile), [profile]);
  const [periodId, setPeriodId] = useState<PeriodId>("this_month");
  const [analysis, setAnalysis] = useState<PeriodAnalysis | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      const period = periodRange(periodId);
      setAnalysis(null);
      Promise.all([loadIntervals(db, period.start, period.end), loadMeterReadings(db)])
        .then(([intervals, meter]) => {
          if (!active) return;
          setAnalysis(analyzePeriod(contract, intervals, meter, zones.map((z) => z.id), period.start, period.end));
          setError(null);
        })
        .catch((e: Error) => active && setError(e.message));
      return () => {
        active = false;
      };
    }, [db, contract, zones, periodId]),
  );

  const zoneNames = Object.fromEntries(zones.map((z) => [z.id, z.name]));
  const cost = analysis?.cost;

  return (
    <Screen>
      <ChipGroup options={PERIODS.map((p) => ({ value: p, label: PERIOD_LABELS[p] }))} value={periodId} onChange={setPeriodId} />

      {error ? <Notice kind="error">{`Nie udało się policzyć kosztów: ${error}`}</Notice> : null}
      {!analysis && !error ? <ActivityIndicator /> : null}

      {analysis?.source === "none" && (
        <Card>
          <Heading>Brak danych w tym okresie</Heading>
          <Body muted>Dodaj dane, żeby zobaczyć koszty w podziale na strefy {profile.tariffCode}.</Body>
          <Button label="Importuj plik z eBOK (CSV)" onPress={() => router.push("/import")} />
          <Button label="Wpisz odczyt licznika" variant="secondary" onPress={() => router.push("/meter-reading")} />
        </Card>
      )}

      {cost && analysis && (
        <>
          <Card>
            <Body muted>
              {formatDate(cost.periodStart)} – {formatDate(new Date(cost.periodEnd.getTime() - 1))}, {SOURCE_LABELS[analysis.source]}
            </Body>
            <Row wrap>
              <Stat label="Koszt brutto" value={formatPln(cost.gross)} emphasis />
            </Row>
            <Row wrap>
              <Stat label="Zużycie" value={formatKWh(cost.totalImportKWh)} />
              <Stat label="Średnia cena" value={`${formatNumber(cost.averageGrossPerKWh, 2)} zł/kWh`} />
            </Row>
            <Row wrap>
              <Stat label="Zmienne (netto)" value={formatPln(cost.variableNet)} />
              <Stat label="Opłaty stałe (netto)" value={formatPln(cost.fixedNet)} />
            </Row>
          </Card>

          <Card title={`Strefy ${profile.tariffCode}`}>
            <ZoneBreakdown cost={cost} />
          </Card>

          {analysis.hourlyProfile ? (
            <Card title="Średnia doba">
              <Body muted>Średnie zużycie w każdej godzinie. Kolor pokazuje strefę w dniu roboczym.</Body>
              <HourlyChart profile={analysis.hourlyProfile} zoneNames={zoneNames} />
            </Card>
          ) : (
            <Notice>Wykres godzinowy i porównanie taryf wymagają danych godzinowych z pliku. Odczyty licznika wystarczą do kosztów w strefach.</Notice>
          )}

          {cost.warnings.length > 0 && (
            <Notice kind="warning">
              <View style={{ gap: 4 }}>
                {cost.warnings.map((w) => (
                  <Body key={w}>{w}</Body>
                ))}
              </View>
            </Notice>
          )}
        </>
      )}
    </Screen>
  );
}
