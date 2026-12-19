import { router, useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useMemo, useState } from "react";
import { View } from "react-native";
import {
  deleteMeterReading,
  loadImports,
  loadMeterReadings,
  loadSummary,
  type DataSummary,
  type ImportRecord,
  type StoredMeterReading,
} from "../../db/repo";
import { formatDate, formatDateTime, formatNumber } from "../../lib/format";
import { zonesFor } from "../../lib/profile";
import { useRequiredProfile } from "../../state/ProfileContext";
import { Body, Button, Card, Screen } from "../../ui/components";
import { ConfirmButton } from "../../ui/ConfirmButton";
import { colors, spacing } from "../../ui/theme";

export default function DataScreen() {
  const db = useSQLiteContext();
  const profile = useRequiredProfile();
  const zones = useMemo(() => zonesFor(profile), [profile]);
  const [summary, setSummary] = useState<DataSummary | null>(null);
  const [meter, setMeter] = useState<StoredMeterReading[]>([]);
  const [imports, setImports] = useState<ImportRecord[]>([]);

  const reload = useCallback(() => {
    loadSummary(db).then(setSummary);
    loadMeterReadings(db).then(setMeter);
    loadImports(db).then(setImports);
  }, [db]);
  useFocusEffect(reload);

  return (
    <Screen>
      <Card title="Dane pomiarowe z plików">
        {summary && summary.intervalCount > 0 ? (
          <Body>
            {formatNumber(summary.intervalCount, 0)} pomiarów od {formatDate(new Date(summary.firstMs!))} do{" "}
            {formatDate(new Date(summary.lastMs! - 1))}
          </Body>
        ) : (
          <Body muted>Brak. Plik CSV z eBOK daje najdokładniejsze analizy i porównanie taryf.</Body>
        )}
        <Button label="Importuj plik CSV" onPress={() => router.push("/import")} />
        {imports.map((i) => (
          <Body key={i.id} muted>
            {formatDateTime(i.importedAt)} · {i.fileName} · {formatNumber(i.readings, 0)} pomiarów
            {i.rowIssues ? `, ${i.rowIssues} błędnych wierszy` : ""}
          </Body>
        ))}
      </Card>

      <Card title="Odczyty licznika">
        <Body muted>
          Wystarczą do kosztów w strefach. Najlepiej co tydzień o podobnej porze. Do policzenia zużycia potrzebne są co najmniej
          dwa odczyty.
        </Body>
        <Button label="Dodaj odczyt" onPress={() => router.push("/meter-reading")} />
        {[...meter].reverse().map((r) => (
          <View key={r.id} style={{ borderTopWidth: 1, borderColor: colors.border, paddingTop: spacing.sm, gap: spacing.xs }}>
            <Body>
              {formatDateTime(r.at)}
              {r.meterReplaced ? " · wymiana licznika" : ""}
            </Body>
            <Body muted>{zones.map((z) => `${z.name}: ${formatNumber(r.importRegisters[z.id] ?? NaN, 1)}`).join(" · ")}</Body>
            <ConfirmButton label="Usuń" confirmLabel="Na pewno usunąć?" onConfirm={() => deleteMeterReading(db, r.id).then(reload)} />
          </View>
        ))}
      </Card>
    </Screen>
  );
}
