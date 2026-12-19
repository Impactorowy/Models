import { catalog, type TariffCode } from "@energy-analyzer/core";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { contractFor, type Profile } from "../lib/profile";
import { useProfile } from "../state/ProfileContext";
import { Body, Button, Card, Heading, Notice, OptionList, Row, Screen } from "../ui/components";
import { spacing } from "../ui/theme";

const TARIFF_DESCRIPTIONS: Record<string, string> = {
  G11: "Jedna cena przez całą dobę",
  G12: "Tańsza noc i popołudniowa przerwa",
  G12w: "Jak G12, a do tego tańsze całe weekendy i święta",
  G13: "Trzy strefy: dwa szczyty w dni robocze i tańsza reszta doby oraz weekendy",
};

type Step = "operator" | "tariff" | "seller" | "pv" | "summary";
const STEPS: Step[] = ["operator", "tariff", "seller", "pv", "summary"];

export default function Onboarding() {
  const { profile, setProfile } = useProfile();
  const [step, setStep] = useState<Step>("operator");
  const [operatorId, setOperatorId] = useState<string | undefined>(profile?.operatorId);
  const [tariffCode, setTariffCode] = useState<TariffCode | undefined>(profile?.tariffCode);
  const [sellerId, setSellerId] = useState<string | undefined>(profile?.sellerId);
  const [hasPV, setHasPV] = useState<"yes" | "no" | undefined>(profile ? (profile.hasPV ? "yes" : "no") : undefined);

  const index = STEPS.indexOf(step);
  const next = () => setStep(STEPS[index + 1]!);
  const back = () => setStep(STEPS[index - 1]!);

  const canContinue =
    (step === "operator" && operatorId) ||
    (step === "tariff" && tariffCode) ||
    (step === "seller" && sellerId) ||
    (step === "pv" && hasPV) ||
    step === "summary";

  const finish = async () => {
    const p: Profile = {
      operatorId: operatorId!,
      tariffCode: tariffCode!,
      sellerId: sellerId!,
      hasPV: hasPV === "yes",
      vatRate: catalog.DEFAULT_VAT_RATE,
    };
    contractFor(p); // rzuci wyjątek, jeśli w katalogu brakuje kombinacji
    await setProfile(p);
    router.replace("/");
  };

  return (
    <Screen>
      <Row>
        <View style={{ flex: 1 }}>
          <Body muted>
            Krok {index + 1} z {STEPS.length}
          </Body>
        </View>
        {profile ? (
          <View>
            <Button label="Anuluj" variant="secondary" onPress={() => router.back()} />
          </View>
        ) : null}
      </Row>

      {step === "operator" && (
        <Card>
          <Heading>Kto dostarcza prąd siecią?</Heading>
          <Body muted>Operator sieci (OSD) jest na fakturze, zwykle w części „Dystrybucja”. Od niego zależą godziny stref.</Body>
          <OptionList
            options={catalog.operators.map((o) => ({ value: o.id, label: o.name }))}
            value={operatorId}
            onChange={(id) => {
              setOperatorId(id);
              setSellerId(catalog.defaultSellerByOperator[id]);
              if (tariffCode && !catalog.availableTariffCodes(id).includes(tariffCode)) setTariffCode(undefined);
            }}
          />
        </Card>
      )}

      {step === "tariff" && operatorId && (
        <Card>
          <Heading>Jaką masz taryfę?</Heading>
          <Body muted>Grupa taryfowa jest na fakturze i w umowie, np. „G13”.</Body>
          <OptionList
            options={catalog.availableTariffCodes(operatorId).map((c) => ({
              value: c,
              label: c,
              description: TARIFF_DESCRIPTIONS[c],
            }))}
            value={tariffCode}
            onChange={setTariffCode}
          />
        </Card>
      )}

      {step === "seller" && (
        <Card>
          <Heading>Kto sprzedaje Ci energię?</Heading>
          <Body muted>
            Przy umowie kompleksowej to zwykle firma z tej samej grupy co operator. Zaznaczyliśmy ją domyślnie.
          </Body>
          <OptionList
            options={catalog.sellers.map((s) => ({
              value: s.id,
              label: s.name,
              ...(s.id === catalog.defaultSellerByOperator[operatorId ?? ""] ? { description: "Sprzedawca z urzędu na Twoim obszarze" } : {}),
            }))}
            value={sellerId}
            onChange={setSellerId}
          />
        </Card>
      )}

      {step === "pv" && (
        <Card>
          <Heading>Masz fotowoltaikę?</Heading>
          <Body muted>Wtedy w formularzach pojawią się też pola na energię oddaną do sieci.</Body>
          <OptionList
            options={[
              { value: "no", label: "Nie" },
              { value: "yes", label: "Tak", description: "Rozliczenie prosumenckie dodamy w kolejnej wersji" },
            ]}
            value={hasPV}
            onChange={setHasPV}
          />
        </Card>
      )}

      {step === "summary" && (
        <Card>
          <Heading>Gotowe</Heading>
          <Body>Po zapisaniu dodaj dane na jeden z dwóch sposobów:</Body>
          <View style={{ gap: spacing.sm }}>
            <Body>• Plik z danymi godzinowymi z serwisu operatora (eBOK) – najdokładniejsze analizy.</Body>
            <Body>• Odczyty licznika wpisywane ręcznie, np. raz w tygodniu – wystarczą do kosztów w strefach.</Body>
          </View>
          <Notice kind="warning">
            Stawki w aplikacji są na razie przykładowe. Wyniki pokazują, jak działa analiza, ale nie są jeszcze rachunkiem.
          </Notice>
        </Card>
      )}

      <Row>
        {index > 0 ? (
          <View style={{ flex: 1 }}>
            <Button label="Wstecz" variant="secondary" onPress={back} />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          {step === "summary" ? (
            <Button label="Zapisz i zacznij" onPress={finish} />
          ) : (
            <Button label="Dalej" onPress={next} disabled={!canContinue} />
          )}
        </View>
      </Row>
    </Screen>
  );
}
