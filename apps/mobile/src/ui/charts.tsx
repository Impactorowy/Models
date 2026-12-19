import type { CostBreakdown } from "@energy-analyzer/core";
import { Text, View } from "react-native";
import { formatKWh, formatNumber, formatPercent, formatPln } from "../lib/format";
import type { HourlyProfile } from "../lib/energy";
import { colors, spacing, zoneColor } from "./theme";

/** Udział stref: pasek proporcji i wiersze z kWh i kosztem. */
export function ZoneBreakdown({ cost }: { cost: CostBreakdown }) {
  const total = cost.totalImportKWh || 1;
  return (
    <View style={{ gap: spacing.md }}>
      <View
        style={{ flexDirection: "row", height: 14, borderRadius: 7, overflow: "hidden", backgroundColor: colors.border }}
        accessibilityLabel="Udział stref w zużyciu"
      >
        {cost.byZone.map((z, i) => (
          <View key={z.zone} style={{ flex: z.importKWh / total, backgroundColor: zoneColor(z.zone, i) }} />
        ))}
      </View>
      {cost.byZone.map((z, i) => (
        <View key={z.zone} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: zoneColor(z.zone, i) }} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15, color: colors.text }}>{z.zoneName}</Text>
            <Text style={{ fontSize: 13, color: colors.muted }}>
              {formatKWh(z.importKWh)} · {formatPercent(z.importKWh / total)} zużycia
            </Text>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={{ fontSize: 15, fontWeight: "600", color: colors.text }}>{formatPln(z.net)}</Text>
            <Text style={{ fontSize: 12, color: colors.muted }}>
              {z.importKWh > 0 ? `${formatNumber(z.net / z.importKWh, 2)} zł/kWh netto` : ""}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Średni profil doby: 24 słupki kolorowane strefą danej godziny w dniu roboczym. */
export function HourlyChart({ profile, zoneNames }: { profile: HourlyProfile; zoneNames: Record<string, string> }) {
  const max = Math.max(...profile.avgKWh, 0.0001);
  const zonesInChart = [...new Set(profile.zones)].filter(Boolean);
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", alignItems: "flex-end", height: 120, gap: 2 }}>
        {profile.avgKWh.map((v, h) => (
          <View
            key={h}
            accessibilityLabel={`Godzina ${h}: ${formatNumber(v, 2)} kWh`}
            style={{
              flex: 1,
              height: `${Math.max(2, (v / max) * 100)}%`,
              backgroundColor: zoneColor(profile.zones[h] ?? ""),
              borderTopLeftRadius: 2,
              borderTopRightRadius: 2,
            }}
          />
        ))}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        {[0, 6, 12, 18, 23].map((h) => (
          <Text key={h} style={{ fontSize: 12, color: colors.muted }}>
            {h}:00
          </Text>
        ))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
        {zonesInChart.map((z) => (
          <View key={z} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: zoneColor(z) }} />
            <Text style={{ fontSize: 12, color: colors.muted }}>{zoneNames[z] ?? z}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
