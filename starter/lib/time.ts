/** Local dates and clock times in a rental's own time zone. */
export const DAY = 86_400_000;

function parts(at: Date, tz: string): Record<string, number> {
  const f = new Intl.DateTimeFormat("en-US", {
    timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric",
  });
  return Object.fromEntries(f.formatToParts(at).filter((p) => p.type !== "literal").map((p) => [p.type, Number(p.value)]));
}

/** The instant a clock in `tz` reads this date and time. In the spring gap it lands an hour later. */
export function zoned(date: string, clock: string, tz: string): Date {
  const want = Date.parse(`${date}T${clock.length === 5 ? `${clock}:00` : clock}Z`);
  const offset = (t: number) => {
    const p = parts(new Date(t), tz);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - t;
  };
  const first = want - offset(want);
  return new Date(want - offset(first));
}

/** "2027-01-08" at the rental. */
export function localDate(at: Date | string, tz: string): string {
  const p = parts(new Date(at), tz);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
}

export const nightsBetween = (from: string, to: string) => Math.max(1, Math.round((Date.parse(to) - Date.parse(from)) / DAY));

export type Lang = "en" | "es";
const LOCALE: Record<Lang, string> = { en: "en-US", es: "es-US" };
const fmt = (at: Date | string, tz: string, lang: Lang, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(LOCALE[lang], { timeZone: tz, ...o }).format(new Date(at)).replace(/\u202f/g, " ");

/** "Jan 8" */
export const shortDate = (at: Date | string, tz: string, lang: Lang = "en") => fmt(at, tz, lang, { month: "short", day: "numeric" });
/** "4:00 PM" */
export const shortTime = (at: Date | string, tz: string, lang: Lang = "en") => fmt(at, tz, lang, { hour: "numeric", minute: "2-digit" });
/** "Fri, Jan 8" */
export const weekday = (at: Date | string, tz: string, lang: Lang = "en") => fmt(at, tz, lang, { weekday: "short", month: "short", day: "numeric" });
/** "Fri, Jan 8, 4:00 PM" */
export const fullTime = (at: Date | string, tz: string, lang: Lang = "en") =>
  `${weekday(at, tz, lang)}, ${shortTime(at, tz, lang)}`;
