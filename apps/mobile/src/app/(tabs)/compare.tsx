import { catalog, compareTariffs, type Comparison } from "@energy-analyzer/core";
import { router, useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";
import { loadIntervals } from "../../db/repo";
import { formatDate, formatKWh, formatNumber, formatPln } from "../../lib/format";
import { PERIOD_LABELS, periodRange, type PeriodId } from "../../lib/periods";
import { contractFor } from "../../lib/profile";
import { useRequiredProfile } from "../../state/ProfileContext";
import { Body, Button, Card, ChipGroup, Heading, Notice, Screen } from "../../ui/components";
import { colors, spacing } from "../../ui/theme";

const PERIODS: PeriodId[] = ["last_30_days", "this_year", "all"];

export default function CompareScreen() {
  const db = useSQLiteContext();
  const profile = useRequiredProfile();
  const [periodId, setPeriodId] = useState<PeriodId>("all");
  const [comparison, setComparison] = useState<Comparison | null | "empty">(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      setComparison(null);
      const period = periodRange(periodId);
      loadIntervals(db, period.start, period.end).then((readings) => {
        if (!active) return;
        if (readings.length === 0) return setComparison("empty");
        // Pierwsza pozycja to obecna taryfa – względem niej liczymy różnicę.
        const codes = [profile.tariffCode, ...catalog.availableTariffCodes(profile.operatorId).filter((c) => c !== profile.tariffCode)];
        const candidates = codes.flatMap((code) => {
          try {
            return [{ label: code, contract: contractFor(profile, code) }];
          } catch {
            return []; // brak cennika tego sprzedawcy dla danej taryfy
          }
        });
        setComparison(compareTariffs(readings, candidates));
      });
      return () => {
        active = false;
      };
    }, [db, profile, periodId]),
  );

  return (
    <Screen>
      <ChipGroup options={PERIODS.map((p) => ({ value: p, label: PERIOD_LABELS[p] }))} value={periodId} onChange={setPeriodId} />
      {comparison === null && <ActivityIndicator />}

      {comparison === "empty" && (
        <Card>
          <Heading>Potrzebne dane godzinowe</Heading>
          <Body muted>
            Porównanie taryf przelicza każdą godzinę Twojego zużycia według innych stref i cen, więc wymaga pliku z danymi
            godzinowymi lub 15-minutowymi.
          </Body>
          <Button label="Importuj plik CSV" onPress={() => router.push("/import")} />
        </Card>
      )}

      {comparison && comparison !== "empty" && comparison.results.length > 0 && (
        <>
          <Card>
            <Body muted>
              Te same dane ({formatKWh(comparison.results[0]!.cost.totalImportKWh)}, {formatDate(comparison.results[0]!.cost.periodStart)} –{" "}
              {formatDate(new Date(comparison.results[0]!.cost.periodEnd.getTime() - 1))}) przeliczone w taryfach dostępnych u Twojego
              operatora. Od najtańszej:
            </Body>
            {comparison.results.map((r) => {
              const current = r.label === profile.tariffCode;
              const diff = r.diffVsFirstGross;
              return (
                <View
                  key={r.label}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    padding: spacing.md,
                    borderRadius: 10,
                    borderWidth: current ? 2 : 1,
                    borderColor: current ? colors.primary : colors.border,
                    gap: spacing.md,
                  }}
                >
                  <Text style={{ fontSize: 18, fontWeight: "700", width: 28, color: colors.muted }}>{r.rank}.</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 17, fontWeight: "600", color: colors.text }}>
                      {r.label}
                      {current ? " · Twoja taryfa" : ""}
                    </Text>
                    <Text style={{ color: colors.muted }}>{formatNumber(r.cost.averageGrossPerKWh, 2)} zł/kWh średnio</Text>
                  </View>
                  <View style={{ alignItems: "flex-end" }}>
                    <Text style={{ fontSize: 17, fontWeight: "600", color: colors.text }}>{formatPln(r.cost.gross)}</Text>
                    {!current && (
                      <Text style={{ color: diff < 0 ? "#2F9E44" : colors.danger, fontWeight: "600" }}>
                        {diff < 0 ? `taniej o ${formatPln(-diff)}` : `drożej o ${formatPln(diff)}`}
                      </Text>
                    )}
                  </View>
                </View>
              );
            })}
          </Card>
          {[...comparison.warnings, ...(comparison.results[0]!.cost.warnings.length ? ["Stawki w katalogu są przykładowe – ranking pokazuje działanie, nie rzeczywiste oszczędności."] : [])].map((w) => (
            <Notice key={w} kind="warning">
              {w}
            </Notice>
          ))}
        </>
      )}
    </Screen>
  );
}
