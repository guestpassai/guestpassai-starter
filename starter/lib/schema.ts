/**
 * Every shape in the starter, in one place. schemas/*.json is generated from
 * this file (npm run schemas), and the API, the MCP server and the paid
 * builder kit all use the same shapes.
 */
import * as z from "zod/v4";

const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use 24-hour time, like 16:00");
const id = z.string().regex(/^[a-z0-9][a-z0-9-]{0,62}$/, "Use lowercase letters, numbers and dashes");
const secretText = (what: string) => z.string().min(1).describe(`${what} Write "env:NAME" to read it from .env.local and keep it out of git.`);

const zone = z.string().refine((tz) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}, "Use a time zone name like America/Los_Angeles");

// ---- The public, read-only shapes: /api/v1 and the MCP server ----
// No phone, email, door code, Wi-Fi password or booking-site code is in any of them.

export const CHANNELS = ["airbnb", "vrbo", "booking", "direct", "other"] as const;

export const RentalSchema = z.object({
  id,
  name: z.string(),
  timezone: z.string(),
  checkIn: clock,
  checkOut: clock,
  maxGuests: z.number().int().positive().nullable(),
});
export type Rental = z.infer<typeof RentalSchema>;

export const StaySchema = z.object({
  id: z.string().describe("Opaque. Never the booking site's confirmation code."),
  rentalId: id,
  startsAt: z.iso.datetime().describe("Check-in, UTC"),
  endsAt: z.iso.datetime().describe("Checkout, UTC"),
  nights: z.number().int().positive(),
  guestFirstName: z.string().nullable().describe("Null when the calendar does not carry names. Airbnb's never does."),
  guestCount: z.number().int().positive().nullable(),
  channel: z.enum(CHANNELS),
});
export type Stay = z.infer<typeof StaySchema>;

export const SectionSchema = z.object({
  id,
  title: z.string().min(1).max(80),
  body: z.string().min(1).max(4000),
});

export const GuideSchema = z.object({
  rentalId: id,
  rules: z.array(z.string()),
  checkoutSteps: z.array(z.string()),
  sections: z.array(SectionSchema),
});
export type Guide = z.infer<typeof GuideSchema>;

export const SIGNAL_KINDS = [
  "person", "vehicle", "doorbell", "package", "animal", "motion",
  "door_opened", "door_closed", "lock_code_used",
  "noise", "smoke", "air_quality", "water_leak", "freeze", "temperature", "thermostat_changed",
  "tamper", "device_offline", "device_online",
] as const;

/** What a sensor sends to POST /api/signals/<rental id>. */
export const SignalInputSchema = z.object({
  id: z.string().min(1).max(200).describe("The sensor's own event id. A repeat is ignored."),
  kind: z.enum(SIGNAL_KINDS),
  at: z.iso.datetime({ offset: true }).describe("When it happened at the house"),
  device: z.string().min(1).max(100).describe("A name you will recognize, like Front door"),
  value: z.number().optional().describe("A reading: decibels, degrees F, PM2.5"),
  detail: z.record(z.string(), z.unknown()).optional().describe("Anything else. Kept, but never returned by the API or the MCP server."),
});
export type SignalInput = z.infer<typeof SignalInputSchema>;

export const SignalSchema = z.object({
  id: z.string(),
  kind: z.enum(SIGNAL_KINDS),
  at: z.iso.datetime({ offset: true }),
  device: z.string(),
  value: z.number().nullable(),
});
export type Signal = z.infer<typeof SignalSchema>;

/** Calendars that could not be read, in plain words. A list with problems may be missing stays. */
const problems = z.array(z.string()).optional();
export const RentalsResponse = z.object({ rentals: z.array(RentalSchema) });
export const StaysResponse = z.object({ stays: z.array(StaySchema), problems });
export const GuideResponse = z.object({ guide: GuideSchema });
export const SignalsResponse = z.object({ signals: z.array(SignalSchema) });

// ---- Stay events, sent out by the Home Assistant and webhook plugins ----

export const EVENT_TYPES = ["stay.arrival_day", "stay.started", "stay.ended"] as const;
export const StayEventSchema = z.object({
  id: z.string().describe("The same event always has the same id, so a receiver can drop repeats"),
  type: z.enum(EVENT_TYPES),
  at: z.iso.datetime(),
  rental: z.object({ id, name: z.string() }),
  stay: StaySchema.omit({ rentalId: true }),
});
export type StayEvent = z.infer<typeof StayEventSchema>;

// ---- rentals/<id>.json ----

export const CALENDAR_TYPES = ["airbnb", "vrbo", "booking", "other"] as const;
const words = z.strictObject({
  rules: z.array(z.string().min(1)).optional(),
  checkoutSteps: z.array(z.string().min(1)).optional(),
  guide: z.array(SectionSchema).optional(),
});

export const TEXT_KINDS = ["before", "arrival", "checkout"] as const;
const texts = z.partialRecord(z.enum(TEXT_KINDS), z.string().min(1).max(1000));

export const RentalFileSchema = z.strictObject({
  $schema: z.string().optional(),
  name: z.string().min(1).max(80),
  timezone: zone,
  checkIn: clock.default("16:00"),
  checkOut: clock.default("10:00"),
  maxGuests: z.number().int().positive().optional(),
  photo: z.string().regex(/^\/[\w./-]+$/, "Put the picture in public/ and write its path, like /cabin.jpg").optional(),
  host: z.strictObject({ name: z.string().optional(), phone: secretText("Shown to guests as a Text the host button.").optional() }).default({}),
  wifi: z.strictObject({ name: z.string(), password: secretText("The Wi-Fi password.") }).optional(),
  doorCode: secretText("One standing door code. Guests see it from 9 AM on arrival day until an hour after checkout.").optional(),
  calendars: z.array(z.strictObject({
    type: z.enum(CALENDAR_TYPES).describe("Which site the link is from. Use other for Google, Outlook, iCloud and anything else."),
    url: secretText("The calendar export link. \"demo\" gives made-up stays."),
    match: z.string().optional().describe("For one calendar that holds several rentals: only read events that mention this."),
  })).default([]),
  rules: z.array(z.string().min(1)).default([]),
  checkoutSteps: z.array(z.string().min(1)).default([]),
  guide: z.array(SectionSchema).default([]),
  es: words.optional().describe("The same words in Spanish. Anything left out shows in English."),
  texts: z.strictObject({ en: texts.optional(), es: texts.optional() }).optional().describe("Your own wording for the three guest texts"),
  send: z.array(z.strictObject({
    plug: z.enum(["home_assistant", "webhook"]),
    url: secretText("Where stay events go."),
    secret: secretText("Signs the webhook.").optional(),
  })).default([]),
});
export type RentalFile = z.infer<typeof RentalFileSchema>;
/** A rental file with its id (the file name) and every env: value looked up. */
export type RentalConfig = RentalFile & { id: string; missing: string[] };
