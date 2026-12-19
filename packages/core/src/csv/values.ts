/**
 * Liczby i daty w formatach spotykanych w eksportach polskich operatorów.
 */

/** "1 234,56" / "1234.56" / "1.234,56" / "1,234.56" → liczba; puste lub nieliczbowe → NaN. */
export function parseNumber(text: string): number {
  let s = text.trim().replace(/[\s\u00A0\u202F]/g, "").replace(/(kWh|Wh|zł)$/i, "");
  if (s === "" || s === "-") return NaN;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma >= 0 && lastDot >= 0) {
    const decimal = lastComma > lastDot ? "," : ".";
    const thousands = decimal === "," ? "." : ",";
    s = s.split(thousands).join("").replace(decimal, ".");
  } else if (lastComma >= 0) {
    s = s.replace(",", ".");
  }
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

export interface ParsedDate {
  year: number;
  month: number;
  day: number;
}

export interface ParsedTime {
  hour: number;
  minute: number;
}

/** Data na początku tekstu: YYYY-MM-DD, YYYY.MM.DD, YYYY/MM/DD, DD.MM.YYYY, DD-MM-YYYY, DD/MM/YYYY. */
export function parseDate(text: string): ParsedDate | undefined {
  const s = text.trim();
  let m = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/.exec(s);
  let parts: ParsedDate | undefined;
  if (m) parts = { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
  else {
    m = /^(\d{1,2})[-./](\d{1,2})[-./](\d{4})/.exec(s);
    if (m) parts = { year: Number(m[3]), month: Number(m[2]), day: Number(m[1]) };
  }
  if (!parts) return undefined;
  const check = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  if (check.getUTCMonth() !== parts.month - 1 || check.getUTCDate() !== parts.day) return undefined;
  return parts;
}

/**
 * Pierwsza godzina w tekście ("HH:MM" lub "HH:MM:SS"), także w polu z datą
 * ("2026-01-05 13:00") albo w zakresie ("13:00 - 14:00" → 13:00). Dopuszcza 24:00.
 */
export function parseTime(text: string): ParsedTime | undefined {
  const s = text.trim();
  const withoutDate = s.replace(/^(\d{4}[-./]\d{1,2}[-./]\d{1,2}|\d{1,2}[-./]\d{1,2}[-./]\d{4})[T\s]*/, "");
  const m = /(\d{1,2}):(\d{2})(?::\d{2})?/.exec(withoutDate);
  if (!m) return undefined;
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  if (minute > 59 || hour > 24 || (hour === 24 && minute !== 0)) return undefined;
  return { hour, minute };
}
