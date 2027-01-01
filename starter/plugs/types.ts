/**
 * The plug interface. A plug connects one outside system to Guest Pass and
 * knows nothing about the rest of the app. Two kinds live here:
 *
 *   CalendarPlug  brings stays in   (plugs/ical.ts)
 *   EventPlug     sends events out  (plugs/home-assistant.ts, plugs/webhook.ts)
 *
 * Sensors need no plug: anything that can send a web request can post a
 * signal to /api/signals/<rental id>. See docs/plugs.md.
 */
import type { RentalConfig, StayEvent } from "../lib/schema.ts";

export type Calendar = RentalConfig["calendars"][number];
export type SendTarget = RentalConfig["send"][number];

/** One stay as a calendar tells it. No phone, email or last name, on purpose. */
export interface Booking {
  /** The calendar's own id for the stay. It is hashed before anything sees it. */
  externalId: string;
  startsAt: Date;
  endsAt: Date;
  guestFirstName: string | null;
  guestCount: number | null;
  channel: "airbnb" | "vrbo" | "booking" | "direct" | "other";
}

export interface CalendarPlug {
  bookings(calendar: Calendar, rental: RentalConfig, now: Date): Promise<Booking[]>;
}

export interface EventPlug {
  /** Throws PlugError when the other side did not take it, so it is tried again. */
  send(target: SendTarget, event: StayEvent): Promise<void>;
}

/** An error whose words are safe to show: no links, keys or guest details. */
export class PlugError extends Error {}
