import Constants from "expo-constants";
import { router } from "expo-router";
import { useSQLiteContext } from "expo-sqlite";
import { useState } from "react";
import { clearAllData } from "../../db/repo";
import { operatorName, sellerName } from "../../lib/profile";
import { useRequiredProfile } from "../../state/ProfileContext";
import { Body, Button, Card, Notice, Screen } from "../../ui/components";
import { ConfirmButton } from "../../ui/ConfirmButton";

export default function SettingsScreen() {
  const db = useSQLiteContext();
  const profile = useRequiredProfile();
  const [cleared, setCleared] = useState(false);

  return (
    <Screen>
      <Card title="Twoja umowa">
        <Body>Operator: {operatorName(profile.operatorId)}</Body>
        <Body>Taryfa: {profile.tariffCode}</Body>
        <Body>Sprzedawca: {sellerName(profile.sellerId)}</Body>
        <Body>Fotowoltaika: {profile.hasPV ? "tak" : "nie"}</Body>
        <Button label="Zmień" variant="secondary" onPress={() => router.push("/onboarding")} />
      </Card>

      <Card title="Stawki">
        <Notice kind="warning">
          Stawki dystrybucji i ceny energii w tej wersji są przykładowe. Godziny stref są typowe dla taryf w Polsce, ale mogą się różnić
          u Twojego operatora.
        </Notice>
      </Card>

      <Card title="Twoje dane">
        <Body muted>Wszystkie dane są zapisane tylko na tym urządzeniu.</Body>
        {cleared ? <Body>Dane pomiarowe i odczyty zostały usunięte.</Body> : null}
        <ConfirmButton
          label="Usuń wszystkie dane pomiarowe i odczyty"
          confirmLabel="Na pewno? Tego nie da się cofnąć"
          onConfirm={() => clearAllData(db).then(() => setCleared(true))}
        />
      </Card>

      <Body muted>Wersja {Constants.expoConfig?.version ?? "?"}</Body>
    </Screen>
  );
}
