import { toLocal } from "@energy-analyzer/core";

/** Formatowanie po polsku bez zależności od Intl (spójne na każdej platformie). */

export function formatNumber(value: number, decimals = 2): string {
  const fixed = Math.abs(value).toFixed(decimals);
  const [int, frac] = fixed.split(".");
  const grouped = int!.replace(/\B(?=(\d{3})+(?!\d))/g, "\u00A0");
  return `${value < 0 ? "−" : ""}${grouped}${frac ? `,${frac}` : ""}`;
}

export const formatPln = (value: number) => `${formatNumber(value, 2)}\u00A0zł`;
export const formatKWh = (value: number, decimals = 1) => `${formatNumber(value, decimals)}\u00A0kWh`;
export const formatPercent = (share: number) => `${formatNumber(share * 100, 0)}%`;

const pad = (n: number) => String(n).padStart(2, "0");

/** "05.01.2026" w czasie polskim. */
export function formatDate(d: Date): string {
  const l = toLocal(d);
  return `${pad(l.day)}.${pad(l.month)}.${l.year}`;
}

/** "05.01.2026 13:00" w czasie polskim. */
export function formatDateTime(d: Date): string {
  const l = toLocal(d);
  return `${formatDate(d)} ${pad(l.hour)}:${pad(l.minute)}`;
}
