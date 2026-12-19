import { parseNumber, toLocal, validateMeterReadings, type MeterReading, type MeterReadingIssue } from "@energy-analyzer/core";
import { router, useFocusEffect } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useCallback, useMemo, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { addMeterReading, loadMeterReadings, type StoredMeterReading } from "../db/repo";
import { parseLocalDateTime } from "../lib/dateInput";
import { formatDate, formatNumber } from "../lib/format";
import { zonesFor } from "../lib/profile";
import { useRequiredProfile } from "../state/ProfileContext";
import { Body, Button, Card, Field, Notice, Screen } from "../ui/components";
import { colors, spacing } from "../ui/theme";

const pad = (n: number) => String(n).padStart(2, "0");

function nowFields() {
  const l = toLocal(new Date());
  return { date: `${pad(l.day)}.${pad(l.month)}.${l.year}`, time: `${pad(l.hour)}:${pad(l.minute)}` };
}

export default function MeterReadingScreen() {
  const db = useSQLiteContext();
  const profile = useRequiredProfile();
  const zones = useMemo(() => zonesFor(profile), [profile]);
  const zoneIds = zones.map((z) => z.id);

  const [existing, setExisting] = useState<StoredMeterReading[]>([]);
  const [issues, setIssues] = useState<MeterReadingIssue[] | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Każda zmiana w formularzu unieważnia wcześniejsze błędy i ostrzeżenia.
  const editing =
    <T,>(setter: (v: T) => void) =>
    (v: T) => {
      setter(v);
      setIssues(null);
      setFormError(null);
    };
  const [date, setDateRaw] = useState(nowFields().date);
  const [time, setTimeRaw] = useState(nowFields().time);
  const [imports, setImportsRaw] = useState<Record<string, string>>({});
  const [exports, setExportsRaw] = useState<Record<string, string>>({});
  const [meterReplaced, setMeterReplacedRaw] = useState(false);
  const setDate = editing(setDateRaw);
  const setTime = editing(setTimeRaw);
  const setImports = editing(setImportsRaw);
  const setExports = editing(setExportsRaw);
  const setMeterReplaced = editing(setMeterReplacedRaw);

  useFocusEffect(
    useCallback(() => {
      loadMeterReadings(db).then(setExisting);
    }, [db]),
  );
  const last = existing.at(-1);

  /** Buduje odczyt z formularza; zwraca komunikat, jeśli czegoś brakuje. */
  const build = (): { reading?: MeterReading; error?: string } => {
    const at = parseLocalDateTime(date, time);
    if (!at.value) return { error: at.error };
    const importRegisters: Record<string, number> = {};
    for (const z of zones) {
      const v = parseNumber(imports[z.id] ?? "");
      if (!Number.isFinite(v)) return { error: `Wpisz stan licznika dla strefy „${z.name}”` };
      importRegisters[z.id] = v;
    }
    let exportRegisters: Record<string, number> | undefined;
    if (profile.hasPV && zones.some((z) => (exports[z.id] ?? "").trim() !== "")) {
      exportRegisters = {};
      for (const z of zones) {
        const v = parseNumber(exports[z.id] ?? "");
        if (!Number.isFinite(v)) return { error: `Wpisz stan oddania dla strefy „${z.name}” albo zostaw wszystkie pola oddania puste` };
        exportRegisters[z.id] = v;
      }
    }
    return {
      reading: { at: at.value, importRegisters, ...(exportRegisters ? { exportRegisters } : {}), ...(meterReplaced ? { meterReplaced } : {}) },
    };
  };

  const save = async (force = false) => {
    setFormError(null);
    const { reading, error } = build();
    if (!reading) return setFormError(error ?? "Uzupełnij formularz");

    // Sprawdzamy nowy odczyt razem z dotychczasowymi (kolejność dat, spadki stanów, skoki zużycia).
    const all = [...existing.filter((r) => r.at.getTime() !== reading.at.getTime()), reading].sort(
      (a, b) => a.at.getTime() - b.at.getTime(),
    );
    const newIndex = all.indexOf(reading);
    const zoneNames = Object.fromEntries(zones.map((z) => [z.id, z.name]));
    const relevant = validateMeterReadings(all, zoneIds, { zoneNames }).filter((i) => i.index === newIndex || i.index === newIndex + 1);
    setIssues(relevant);
    if (relevant.some((i) => i.severity === "error")) return;
    if (relevant.length > 0 && !force) return;

    await addMeterReading(db, reading);
    router.back();
  };

  const errors = issues?.filter((i) => i.severity === "error") ?? [];
  const warnings = issues?.filter((i) => i.severity === "warning") ?? [];

  return (
    <Screen>
      <Card>
        <Body muted>
          Przepisz stany z wyświetlacza licznika. Licznik wielostrefowy pokazuje je na zmianę, każdą strefę z osobnym kodem (np. 1.8.1,
          1.8.2). Który kod odpowiada której strefie, sprawdzisz na fakturze lub w eBOK.
        </Body>
        <View style={{ flexDirection: "row", gap: spacing.md }}>
          <View style={{ flex: 1 }}>
            <Field label="Data" value={date} onChangeText={setDate} placeholder="DD.MM.RRRR" inputMode="numeric" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Godzina" value={time} onChangeText={setTime} placeholder="GG:MM" inputMode="numeric" />
          </View>
        </View>
      </Card>

      <Card title="Pobór z sieci [kWh]">
        {zones.map((z) => (
          <Field
            key={z.id}
            label={`${z.name}${z.importRegister ? ` (${z.importRegister})` : ""}`}
            value={imports[z.id] ?? ""}
            onChangeText={(v) => setImports({ ...imports, [z.id]: v })}
            inputMode="decimal"
            placeholder={last ? formatNumber(last.importRegisters[z.id] ?? 0, 1) : "np. 12345,6"}
            hint={last ? `Poprzedni odczyt (${formatDate(last.at)}): ${formatNumber(last.importRegisters[z.id] ?? 0, 1)}` : undefined}
          />
        ))}
      </Card>

      {profile.hasPV && (
        <Card title="Oddanie do sieci [kWh] – opcjonalnie">
          {zones.map((z) => (
            <Field
              key={z.id}
              label={`${z.name}${z.exportRegister ? ` (${z.exportRegister})` : ""}`}
              value={exports[z.id] ?? ""}
              onChangeText={(v) => setExports({ ...exports, [z.id]: v })}
              inputMode="decimal"
            />
          ))}
        </Card>
      )}

      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked: meterReplaced }}
        onPress={() => setMeterReplaced(!meterReplaced)}
        style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center" }}
      >
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 4,
            borderWidth: 2,
            borderColor: colors.primary,
            backgroundColor: meterReplaced ? colors.primary : "transparent",
          }}
        />
        <Text style={{ fontSize: 15, color: colors.text }}>Od poprzedniego odczytu wymieniono licznik</Text>
      </Pressable>

      {formError ? <Notice kind="error">{formError}</Notice> : null}
      {errors.length > 0 && (
        <Notice kind="error">
          {errors.map((i, k) => (
            <Body key={k}>{i.message}</Body>
          ))}
        </Notice>
      )}
      {errors.length === 0 && warnings.length > 0 && (
        <Notice kind="warning">
          {warnings.map((i, k) => (
            <Body key={k}>{i.message}</Body>
          ))}
        </Notice>
      )}

      {errors.length === 0 && warnings.length > 0 ? (
        <Button label="Zapisz mimo to" onPress={() => save(true)} />
      ) : (
        <Button label="Zapisz odczyt" onPress={() => save()} />
      )}
    </Screen>
  );
}
