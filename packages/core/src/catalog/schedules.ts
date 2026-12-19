import type { DayType, ZoneSchedule } from "../tariff/types";

/**
 * Szablony harmonogramów stref. Godziny są TYPOWE i mogą się różnić między
 * operatorami oraz zmieniać w kolejnych taryfach – każdy wpis katalogu
 * musi zostać zweryfikowany z aktualną taryfą operatora zatwierdzoną przez URE.
 */

const FREE_DAYS: DayType[] = ["saturday", "sunday", "holiday"];
const ALL_DAY = [{ from: "00:00", to: "00:00" }];

export const G11_SCHEDULE: ZoneSchedule = {
  zones: [{ id: "all", name: "Całodobowa", importRegister: "1.8.0", exportRegister: "2.8.0" }],
  rules: [],
  defaultZone: "all",
  holidayCalendar: "PL",
};

/** G12: tańsza strefa nocna i popołudniowa przerwa. Numeracja rejestrów zależy od operatora. */
export const G12_SCHEDULE: ZoneSchedule = {
  zones: [
    { id: "peak", name: "Dzienna (szczytowa)" },
    { id: "offpeak", name: "Nocna (pozaszczytowa)" },
  ],
  rules: [{ zone: "offpeak", windows: [{ from: "13:00", to: "15:00" }, { from: "22:00", to: "06:00" }] }],
  defaultZone: "peak",
  holidayCalendar: "PL",
};

/** G12w: jak G12 plus całe weekendy i święta w strefie tańszej. */
export const G12W_SCHEDULE: ZoneSchedule = {
  zones: G12_SCHEDULE.zones,
  rules: [{ zone: "offpeak", days: FREE_DAYS, windows: ALL_DAY }, ...G12_SCHEDULE.rules],
  defaultZone: "peak",
  holidayCalendar: "PL",
};

const SUMMER = [4, 5, 6, 7, 8, 9];
const WINTER = [10, 11, 12, 1, 2, 3];

/**
 * G13: dwa szczyty w dni robocze (przedpołudniowy i popołudniowy, ten drugi
 * zależny od sezonu), reszta doby oraz weekendy i święta w pozaszczycie.
 */
export const G13_SCHEDULE: ZoneSchedule = {
  zones: [
    { id: "peak_morning", name: "Szczyt przedpołudniowy" },
    { id: "peak_afternoon", name: "Szczyt popołudniowy" },
    { id: "offpeak", name: "Pozaszczytowa" },
  ],
  rules: [
    { zone: "offpeak", days: FREE_DAYS, windows: ALL_DAY },
    { zone: "peak_morning", windows: [{ from: "07:00", to: "13:00" }] },
    { zone: "peak_afternoon", months: SUMMER, windows: [{ from: "19:00", to: "22:00" }] },
    { zone: "peak_afternoon", months: WINTER, windows: [{ from: "16:00", to: "21:00" }] },
  ],
  defaultZone: "offpeak",
  holidayCalendar: "PL",
};
