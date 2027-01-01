/** Every stay at a rental, from all of its calendars. */
import { createHash } from "node:crypto";
import { ical } from "../plugins/ical.ts";
import { PluginError, type Booking } from "../plugins/types.ts";
import type { RentalConfig, Stay } from "./schema.ts";
import { localDate, nightsBetween } from "./time.ts";

const stayId = (rental: string, external: string) => createHash("sha256").update(`${rental}|${external}`).digest("hex").slice(0, 16);

/** `problems` says which calendars could not be read. Show it: without it, a broken link looks like an empty house. */
export async function staysFor(rental: RentalConfig, now = new Date()): Promise<{ stays: Stay[]; problems: string[] }> {
  const problems: string[] = [];
  const bookings: Booking[] = [];
  for (const c of rental.calendars) {
    try {
      bookings.push(...(await ical.bookings(c, rental, now)));
    } catch (e) {
      problems.push(`${rental.name}, ${c.type} calendar: ${e instanceof PluginError ? e.message : "could not be read."}`);
    }
  }
  for (const name of rental.missing) problems.push(`${rental.name}: ${name} is not set.`);
  const same = (a: Booking, b: Booking) =>
    localDate(a.startsAt, rental.timezone) === localDate(b.startsAt, rental.timezone) && localDate(a.endsAt, rental.timezone) === localDate(b.endsAt, rental.timezone);
  const stays = bookings
    // Booking.com copies the other sites' stays into its own export. Keep the original.
    .filter((b) => b.channel !== "booking" || !bookings.some((o) => o.channel !== "booking" && same(o, b)))
    .map((b): Stay => ({
      id: stayId(rental.id, b.externalId),
      rentalId: rental.id,
      startsAt: b.startsAt.toISOString(),
      endsAt: b.endsAt.toISOString(),
      nights: nightsBetween(localDate(b.startsAt, rental.timezone), localDate(b.endsAt, rental.timezone)),
      guestFirstName: b.guestFirstName,
      guestCount: b.guestCount,
      channel: b.channel,
    }))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return { stays, problems };
}

/** Stays that touch any day from `from` to `to`, both counted, in the rental's own time zone. */
export const overlapping = (stays: Stay[], from: string, to: string, tz: string) =>
  stays.filter((s) => localDate(s.startsAt, tz) <= to && localDate(s.endsAt, tz) >= from);
