import { detectCsvMapping, importCsv, type CsvImportResult, type CsvMapping, type MappingSuggestion } from "@energy-analyzer/core";
import { router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { saveImport } from "../db/repo";
import { formatDateTime, formatKWh } from "../lib/format";
import { pickTextFile, type PickedTextFile } from "../lib/pickTextFile";
import { Body, Button, Card, ChipGroup, Heading, Notice, Screen } from "../ui/components";
import { colors, spacing } from "../ui/theme";

type Stage = "pick" | "review" | "done";

const TIMESTAMP_KIND_LABELS = {
  datetime: "data i godzina w jednej kolumnie",
  "date+time": "data i godzina w osobnych kolumnach",
  "date+index": "data i numer godziny w dobie",
};

export default function ImportScreen() {
  const db = useSQLiteContext();
  const [stage, setStage] = useState<Stage>("pick");
  const [file, setFile] = useState<PickedTextFile | null>(null);
  const [suggestion, setSuggestion] = useState<MappingSuggestion | null>(null);
  const [mapping, setMapping] = useState<CsvMapping | null>(null);
  const [result, setResult] = useState<CsvImportResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const choose = async () => {
    setError(null);
    try {
      const picked = await pickTextFile();
      if (!picked) return;
      const s = detectCsvMapping(picked.text);
      setFile(picked);
      setSuggestion(s);
      setMapping(s.mapping ?? null);
      setStage("review");
    } catch (e) {
      setError(`Nie udało się odczytać pliku: ${(e as Error).message}`);
    }
  };

  const runImport = async () => {
    if (!file || !mapping) return;
    setBusy(true);
    setError(null);
    try {
      const r = importCsv(file.text, mapping, `csv:${file.name}`);
      await saveImport(db, file.name, r.readings, r.rowIssues.length);
      setResult(r);
      setStage("done");
    } catch (e) {
      setError(`Import nie powiódł się: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const headers = suggestion?.headers ?? [];
  const columnLabel = (i: number) => headers[i] || `Kolumna ${i + 1}`;
  const columnCount = Math.max(headers.length, ...(suggestion?.preview.map((r) => r.length) ?? [0]));
  const columns = [...Array(columnCount).keys()];
  const update = (patch: Partial<CsvMapping>) => mapping && setMapping({ ...mapping, ...patch });

  return (
    <Screen>
      {error ? <Notice kind="error">{error}</Notice> : null}

      {stage === "pick" && (
        <Card>
          <Heading>Plik z danymi pomiarowymi</Heading>
          <Body>
            Pobierz w serwisie internetowym operatora (eBOK) plik CSV z danymi godzinowymi lub 15-minutowymi z licznika zdalnego
            odczytu, a potem wybierz go tutaj.
          </Body>
          <Body muted>Dane zostają na tym urządzeniu. Nowy plik zastępuje wcześniejsze dane z tego samego okresu.</Body>
          <Button label="Wybierz plik" onPress={choose} />
        </Card>
      )}

      {stage === "review" && file && suggestion && (
        <>
          <Card title={file.name}>
            <Body muted>Kodowanie: {file.encoding === "utf-8" ? "UTF-8" : "Windows-1250"}</Body>
            {suggestion.mapping ? (
              <Body>
                Rozpoznano format: {TIMESTAMP_KIND_LABELS[suggestion.mapping.timestamp.kind]}. Pewność:{" "}
                {suggestion.confidence >= 0.8 ? "wysoka" : suggestion.confidence >= 0.5 ? "średnia – sprawdź ustawienia" : "niska – sprawdź ustawienia"}.
              </Body>
            ) : null}
            {suggestion.notes.map((n) => (
              <Body key={n} muted>
                • {n}
              </Body>
            ))}
          </Card>

          {!mapping ? (
            <Notice kind="error">
              Nie rozpoznaliśmy formatu tego pliku. Jeśli to eksport z eBOK, prześlij nam zanonimizowany przykład – dodamy jego obsługę.
            </Notice>
          ) : (
            <>
              <Card title="Podgląd">
                <PreviewTable headers={columns.map(columnLabel)} rows={suggestion.preview} highlight={mapping.importColumn} />
              </Card>

              <Card title="Ustawienia importu">
                <Body muted>Kolumna z energią pobraną z sieci</Body>
                <ChipGroup
                  options={columns.map((c) => ({ value: c, label: columnLabel(c) }))}
                  value={mapping.importColumn}
                  onChange={(c) => update({ importColumn: c })}
                />
                <Body muted>Kolumna z energią oddaną (fotowoltaika)</Body>
                <ChipGroup
                  options={[{ value: -1, label: "Brak" }, ...columns.map((c) => ({ value: c, label: columnLabel(c) }))]}
                  value={mapping.exportColumn ?? -1}
                  onChange={(c) => update({ exportColumn: c === -1 ? undefined : c })}
                />
                <Body muted>Jednostka</Body>
                <ChipGroup
                  options={[
                    { value: "kWh", label: "kWh" },
                    { value: "Wh", label: "Wh" },
                  ]}
                  value={mapping.unit}
                  onChange={(unit) => update({ unit })}
                />
                <Body muted>Okres pomiaru</Body>
                <ChipGroup
                  options={[
                    { value: 15, label: "15 minut" },
                    { value: 60, label: "1 godzina" },
                  ]}
                  value={mapping.intervalMinutes}
                  onChange={(intervalMinutes) => update({ intervalMinutes })}
                />
                {mapping.timestamp.kind !== "date+index" && (
                  <>
                    <Body muted>Godzina w pliku oznacza</Body>
                    <ChipGroup
                      options={[
                        { value: "start", label: "początek okresu (00:00 = 00:00–01:00)" },
                        { value: "end", label: "koniec okresu (01:00 = 00:00–01:00)" },
                      ]}
                      value={mapping.timestampMeans}
                      onChange={(timestampMeans) => update({ timestampMeans })}
                    />
                  </>
                )}
              </Card>

              <Button label={busy ? "Importowanie…" : "Importuj"} onPress={runImport} disabled={busy} />
            </>
          )}
          <Button label="Wybierz inny plik" variant="secondary" onPress={choose} />
        </>
      )}

      {stage === "done" && result && (
        <Card>
          <Heading>Zaimportowano {result.readings.length} pomiarów</Heading>
          {result.readings.length > 0 && (
            <Body>
              Od {formatDateTime(result.readings[0]!.start)} do {formatDateTime(result.readings.at(-1)!.end)}, razem{" "}
              {formatKWh(result.readings.reduce((s, r) => s + r.importKWh, 0))}.
            </Body>
          )}
          {result.rowIssues.length > 0 && (
            <Notice kind="warning">
              <Body>Pominięto {result.rowIssues.length} wierszy z błędami, np.:</Body>
              {result.rowIssues.slice(0, 3).map((i) => (
                <Body key={i.row} muted>
                  wiersz {i.row}: {i.message}
                </Body>
              ))}
            </Notice>
          )}
          {result.duplicates > 0 && <Body muted>Pominięto {result.duplicates} powtórzonych pomiarów.</Body>}
          {result.gaps.length > 0 && <Body muted>W danych jest {result.gaps.length} luk (brakujące godziny).</Body>}
          <Button label="Gotowe" onPress={() => router.back()} />
        </Card>
      )}
    </Screen>
  );
}

function PreviewTable({ headers, rows, highlight }: { headers: string[]; rows: string[][]; highlight: number }) {
  return (
    <ScrollView horizontal>
      <View>
        {[headers, ...rows].map((row, r) => (
          <View key={r} style={{ flexDirection: "row", borderBottomWidth: 1, borderColor: colors.border }}>
            {headers.map((_, c) => (
              <Text
                key={c}
                numberOfLines={1}
                style={{
                  width: 130,
                  padding: spacing.xs,
                  fontSize: 13,
                  fontWeight: r === 0 ? "600" : "400",
                  color: colors.text,
                  backgroundColor: c === highlight ? colors.infoBg : undefined,
                }}
              >
                {row[c] ?? ""}
              </Text>
            ))}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
