/**
 * Reads stays from a calendar export (.ics).
 *
 *   Airbnb       "Reserved" is a stay, "Airbnb (Not available)" is a block. No names.
 *   Vrbo         "Reserved - Name" is a stay, "Blocked" is a block.
 *   Booking.com  Every event says "CLOSED - Not available", so every event is a stay.
 *   Other        Your own calendar. "Jane, 4 guests" gives a name and a count.
 */
import type { RentalConfig } from "./schema.ts";
import type { Booking, Calendar } from "../plugins/types.ts";
import { PluginError } from "../plugins/types.ts";
import { addDays, DAY, zoned } from "./time.ts";

const BLOCKS: Record<Calendar["type"], RegExp | null> = {
  airbnb: /not available|blocked/i,
  vrbo: /blocked|not available|unavailable|owner hold/i,
  booking: null,
  other: /not available|blocked|unavailable|owner hold|maintenance|cleaning|turnover|closed\b/i,
};

interface Prop { value: string; params: Record<string, string> }
type Event = Record<string, Prop>;

const unescape = (v: string) => v.replace(/\\([nN,;\\])/g, (_, c: string) => (c.toLowerCase() === "n" ? "\n" : c));

/** The VEVENTs in a file. Properties of things inside an event, like alarms, are skipped. */
export function readEvents(text: string): Event[] {
  if (!/^\uFEFF?\s*BEGIN:VCALENDAR/i.test(text)) throw new PluginError("That link is not a calendar file. Copy the export link (it usually ends in .ics) again.");
  const out: Event[] = [];
  let event: Event | null = null;
  let inside = 0;
  for (const line of text.replace(/\r?\n[ \t]/g, "").split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z0-9-]+)((?:;[^=;:]+=(?:"[^"]*"|[^;:]*))*):(.*)$/);
    if (!m) continue;
    const name = m[1].toUpperCase();
    if (name === "BEGIN") {
      if (event) inside++;
      else if (m[3].trim().toUpperCase() === "VEVENT") event = {};
    } else if (name === "END") {
      if (event && inside) inside--;
      else if (event) {
        out.push(event);
        event = null;
      }
    } else if (event && !inside && !event[name]) {
      const params = Object.fromEntries([...m[2].matchAll(/;([^=;:]+)=("[^"]*"|[^;:]*)/g)].map((p) => [p[1].toUpperCase(), p[2].replace(/"/g, "")]));
      event[name] = { value: unescape(m[3]), params };
    }
  }
  return out;
}

/** A date property: an all-day date, or an instant. */
function when(p: Prop | undefined, tz: string): { date: string } | { at: Date } | null {
  const m = p?.value.trim().match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!p || !m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  if (Number.isNaN(Date.parse(date))) return null;
  if (!m[4]) return { date };
  const clock = `${m[4]}:${m[5]}:${m[6]}`;
  if (m[7]) return { at: new Date(`${date}T${clock}Z`) };
  try {
    return { at: zoned(date, clock, p.params.TZID || tz) };
  } catch {
    return { at: zoned(date, clock, tz) }; // Outlook writes zone names only Windows knows.
  }
}

const COUNT = /\b(?:(\d{1,2})\s*(?:guests?|people|persons?|ppl|pax)\b|(?:guests?|people|party of)\s*[:=-]?\s*(\d{1,2})\b)/i;
const NOT_NAMES = /\b(?:phone|email|adults?|child(?:ren)?|kids?|infants?|pets?|dogs?|cats?|notes?|reserved|reservation|booking|booked|stay(?:ing)?|check[- ]?in|check[- ]?out|guests?|people|party(?: of)?|name|arrives?|arrival|family|group|confirmed|airbnb|vrbo|direct|the|and|with)\b/gi;

/** A first name from a title like "Jane Doe, 4 guests, 503-555-0100". The rest is dropped, never stored. */
export function firstName(title: string): string | null {
  const t = title
    .replace(/[^\s@]+@[^\s@]+/g, " ")
    .replace(COUNT, " ")
    .replace(/\+?[\d(][\d\s().-]*/g, " ")
    .replace(NOT_NAMES, " ")
    .replace(/[^\p{L}\p{M}'’\s-]+/gu, " ")
    .trim();
  const names = t.split(/\s+/).filter((w) => /^\p{L}[\p{L}\p{M}'’-]{1,29}$/u.test(w));
  if (!names.length || names.length > 4) return null;
  return names[0][0].toUpperCase() + names[0].slice(1);
}

export function parseCalendar(text: string, calendar: Calendar, rental: RentalConfig, now: Date): Booking[] {
  const tz = rental.timezone;
  const out = new Map<string, Booking>();
  for (const e of readEvents(text)) {
    const title = e.SUMMARY?.value ?? "";
    const notes = e.DESCRIPTION?.value ?? "";
    if (e.STATUS?.value.trim().toUpperCase() === "CANCELLED") continue;
    if (BLOCKS[calendar.type]?.test(title)) continue;
    if (calendar.match && !`${title}\n${notes}\n${e.LOCATION?.value ?? ""}`.toLowerCase().includes(calendar.match.toLowerCase())) continue;
    const start = when(e.DTSTART, tz);
    const end = when(e.DTEND, tz);
    if (!start) continue;
    const startsAt = "date" in start ? zoned(start.date, rental.checkIn, tz) : start.at;
    const endsAt = end
      ? "date" in end ? zoned(end.date, rental.checkOut, tz) : end.at
      : "date" in start ? zoned(addDays(start.date, 1), rental.checkOut, tz) : new Date(startsAt.getTime() + DAY);
    if (endsAt <= startsAt || endsAt.getTime() < now.getTime() - 60 * DAY || startsAt.getTime() > now.getTime() + 400 * DAY) continue;

    const other = calendar.type === "other";
    const count = other ? (title.match(COUNT) ?? notes.match(COUNT)) : null;
    const named = other ? notes.match(/^\s*(?:guest\s*)?name\s*[:=-]\s*(.+)$/im)?.[1] ?? title
      : calendar.type === "vrbo" ? title.match(/^\s*reserved\s*[-:]\s*(.+)$/i)?.[1] : null;
    const externalId = (calendar.type === "airbnb" ? notes.match(/reservations\/details\/([A-Z0-9]{6,14})/i)?.[1] : null)
      ?? (e.UID?.value.trim() || `${e.DTSTART.value}_${e.DTEND?.value ?? ""}`);
    out.set(externalId, {
      externalId,
      startsAt,
      endsAt,
      guestFirstName: named ? firstName(named) : null,
      guestCount: count ? Number(count[1] ?? count[2]) || null : null,
      channel: calendar.type,
    });
  }
  return [...out.values()];
}
