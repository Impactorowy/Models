import Ionicons from "@expo/vector-icons/Ionicons";
import { Redirect, Tabs } from "expo-router";
import { ActivityIndicator, View, type ColorValue } from "react-native";
import { useProfile } from "../../state/ProfileContext";
import { colors } from "../../ui/theme";

type IconName = keyof typeof Ionicons.glyphMap;

// Nawigacja podaje kolor jako ColorValue (może być też liczbą przetworzoną natywnie),
// a ikony przyjmują tylko tekst lub kolor platformowy.
const iconColor = (c: ColorValue) => (c === null || typeof c === "number" ? undefined : c);

function TabIcon({ name, color, size }: { name: IconName; color: ColorValue; size: number }) {
  return <Ionicons name={name} color={iconColor(color)} size={size} />;
}

export default function TabsLayout() {
  const { profile, loading } = useProfile();
  if (loading) {
    return (
      <View style={{ flex: 1, justifyContent: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }
  if (!profile) return <Redirect href="/onboarding" />;

  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: colors.primary }}>
      <Tabs.Screen name="index" options={{ title: "Pulpit", tabBarIcon: (p) => <TabIcon name="speedometer-outline" {...p} /> }} />
      <Tabs.Screen name="data" options={{ title: "Dane", tabBarIcon: (p) => <TabIcon name="document-text-outline" {...p} /> }} />
      <Tabs.Screen name="compare" options={{ title: "Porównanie", tabBarIcon: (p) => <TabIcon name="swap-horizontal-outline" {...p} /> }} />
      <Tabs.Screen name="settings" options={{ title: "Ustawienia", tabBarIcon: (p) => <TabIcon name="settings-outline" {...p} /> }} />
    </Tabs>
  );
}
