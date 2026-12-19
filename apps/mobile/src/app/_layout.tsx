import { Stack } from "expo-router";
import { SQLiteProvider } from "expo-sqlite";
import { StatusBar } from "expo-status-bar";
import { migrateDbIfNeeded } from "../db/schema";
import { ProfileProvider } from "../state/ProfileContext";
import { colors } from "../ui/theme";

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName="energy.db" onInit={migrateDbIfNeeded}>
      <ProfileProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ contentStyle: { backgroundColor: colors.background } }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="onboarding" options={{ title: "Konfiguracja", headerBackVisible: false }} />
          <Stack.Screen name="import" options={{ title: "Import pliku", presentation: "modal" }} />
          <Stack.Screen name="meter-reading" options={{ title: "Odczyt licznika", presentation: "modal" }} />
        </Stack>
      </ProfileProvider>
    </SQLiteProvider>
  );
}
