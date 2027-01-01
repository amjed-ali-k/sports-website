import type { Language } from "./i18n";

/** Events are held at the college, whatever the visitor's own time zone. */
const TIME_ZONE = "Asia/Kolkata";
const DAY = 86_400_000;

const locale = (language: Language) => (language === "ml" ? "ml-IN" : "en-IN");

/** The calendar day at the college, as `YYYY-MM-DD`. */
export const dayKey = (date: Date | string) =>
  new Date(date).toLocaleDateString("en-CA", { timeZone: TIME_ZONE });

const dayNumber = (date: Date | string) => Date.parse(dayKey(date)) / DAY;

type Dates = { startDate: string; endDate: string };

/** Which day of the event today is, and how many it has. */
export const eventDays = ({ startDate, endDate }: Dates, now = new Date()) => {
  const first = dayNumber(startDate);
  const count = Math.max(1, dayNumber(endDate) - first + 1);
  const today = dayNumber(now) - first + 1;
  const phase = today < 1 ? "upcoming" : today > count ? "over" : "live";
  return { count, today, phase } as const;
};

/** The days of an event as `YYYY-MM-DD`. */
export const eventDayKeys = (event: Dates) => {
  const first = dayNumber(event.startDate);
  return Array.from({ length: Math.min(eventDays(event).count, 31) }, (_, i) =>
    new Date((first + i) * DAY).toISOString().slice(0, 10)
  );
};

export const formatTime = (date: string, language: Language) =>
  new Date(date)
    .toLocaleTimeString(locale(language), {
      timeZone: TIME_ZONE,
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
    .toUpperCase();

export const formatDay = (date: string, language: Language) =>
  new Date(date).toLocaleDateString(locale(language), {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "long",
  });

export const formatDate = (date: string, language: Language) =>
  new Date(date).toLocaleDateString(locale(language), {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "long",
    year: "numeric",
  });

export const formatMonth = (date: string, language: Language) =>
  new Date(date).toLocaleDateString(locale(language), {
    timeZone: TIME_ZONE,
    month: "long",
    year: "numeric",
  });

/** Seconds as `11.2 s` or `1:52.3`, metres as `6.42 m`. */
export const formatMark = (
  mark: number | null | undefined,
  type: "time" | "distance" | null | undefined
) => {
  if (mark == null || !type) return null;
  const round = (value: number) => String(Math.round(value * 100) / 100);
  if (type === "distance") return `${round(mark)} m`;
  if (mark < 60) return `${round(mark)} s`;
  const hundredths = Math.round(mark * 100);
  const minutes = Math.floor(hundredths / 6000);
  const [whole, part] = round((hundredths % 6000) / 100).split(".");
  return `${minutes}:${whole.padStart(2, "0")}${part ? `.${part}` : ""}`;
};

/** Departments are known by their short name: "Civil", not "Civil Engineering". */
export const shortName = (name: string) =>
  name.replace(/\s+(engineering|engg\.?|department|dept\.?)$/i, "");
