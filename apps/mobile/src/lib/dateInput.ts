import { fromLocal, NonexistentLocalTimeError, parseDate, parseTime } from "@energy-analyzer/core";

/** Parsuje datę i godzinę wpisane w formularzu (czas polski). Zwraca komunikat błędu zamiast wyjątku. */
export function parseLocalDateTime(dateText: string, timeText: string): { value?: Date; error?: string } {
  const date = parseDate(dateText);
  if (!date) return { error: "Podaj datę w formacie DD.MM.RRRR lub RRRR-MM-DD" };
  const time = timeText.trim() === "" ? { hour: 0, minute: 0 } : parseTime(timeText);
  if (!time || time.hour === 24) return { error: "Podaj godzinę w formacie GG:MM" };
  try {
    return { value: fromLocal(date.year, date.month, date.day, time.hour, time.minute) };
  } catch (e) {
    if (e instanceof NonexistentLocalTimeError) return { error: "Ta godzina nie istnieje (zmiana czasu na letni)" };
    throw e;
  }
}
