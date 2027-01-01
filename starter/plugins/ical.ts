/** Any calendar export link: Airbnb, Vrbo, Booking.com, Google, Outlook, iCloud. */
import { demoCalendar } from "../lib/demo.ts";
import { parseCalendar } from "../lib/ical.ts";
import { PluginError, type CalendarPlugin } from "./types.ts";

const MAX_BYTES = 3_000_000;
const FRESH_MS = 10 * 60_000;
const cache = new Map<string, { at: number; text: string }>();

async function read(raw: string): Promise<string> {
  const link = raw.trim().replace(/^webcals?:\/\//i, "https://");
  if (!/^https:\/\//i.test(link)) throw new PluginError("The calendar link should start with https://.");
  const had = cache.get(link);
  if (had && Date.now() - had.at < FRESH_MS) return had.text;
  let res: Response;
  try {
    res = await fetch(link, { cache: "no-store", signal: AbortSignal.timeout(15_000), headers: { Accept: "text/calendar, */*", "User-Agent": "guestpassai-starter" } });
  } catch {
    throw new PluginError("The calendar did not answer.");
  }
  if (!res.ok) throw new PluginError(`The calendar answered with error ${res.status}. Copy a fresh export link.`);
  const text = await res.text();
  if (text.length > MAX_BYTES) throw new PluginError("The calendar file is too big.");
  cache.set(link, { at: Date.now(), text });
  return text;
}

export const ical: CalendarPlugin = {
  async bookings(calendar, rental, now) {
    const text = calendar.url === "demo" ? demoCalendar(rental, now) : await read(calendar.url);
    return parseCalendar(text, calendar, rental, now);
  },
};
