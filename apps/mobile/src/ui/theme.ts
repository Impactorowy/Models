export const colors = {
  background: "#F4F6F8",
  card: "#FFFFFF",
  text: "#1B1F24",
  muted: "#5F6B7A",
  border: "#DDE3EA",
  primary: "#0B6BCB",
  primaryText: "#FFFFFF",
  danger: "#C92A2A",
  warningBg: "#FFF4E0",
  warningBorder: "#F0B95B",
  infoBg: "#E8F1FB",
  infoBorder: "#9CC3EC",
  errorBg: "#FDECEC",
  errorBorder: "#E8A0A0",
};

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

const ZONE_COLORS: Record<string, string> = {
  all: "#1C7ED6",
  peak: "#F08C00",
  peak_morning: "#F08C00",
  peak_afternoon: "#D9480F",
  offpeak: "#2F9E44",
};
const FALLBACK = ["#7048E8", "#1098AD", "#AE3EC9", "#5C940D"];

export function zoneColor(zone: string, index = 0): string {
  return ZONE_COLORS[zone] ?? FALLBACK[index % FALLBACK.length]!;
}
