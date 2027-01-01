/**
 * Guest links. A link is a signature of the rental and stay, so there is no
 * table of links to leak, and nothing about the guest is in the address.
 */
import { createHmac } from "node:crypto";
import { isDemo, loadRentals, SetupError } from "./rentals.ts";
import type { RentalConfig, Stay } from "./schema.ts";
import { safeEqual } from "./signature.ts";
import { staysFor } from "./stays.ts";
import { localDate, zoned } from "./time.ts";

const REVEAL_CLOCK = "09:00";
const AFTER_CHECKOUT = 60 * 60_000;

function secret(rentals: RentalConfig[]): string {
  const s = process.env.GUESTPASS_SECRET;
  if (s && s.length >= 16) return s;
  // The demo's links open made-up stays, so they may use a known secret. Real stays may not.
  if (isDemo(rentals)) return "demo-house-only";
  throw new SetupError("Set GUESTPASS_SECRET in .env.local to at least 16 random characters. It signs your guest links.");
}

const sign = (key: string, rental: string, stay: string) => createHmac("sha256", key).update(`pass|${rental}|${stay}`).digest("base64url").slice(0, 27);

export const passToken = (stay: Stay, rentals = loadRentals()) => sign(secret(rentals), stay.rentalId, stay.id);

/** When the guest may see the door code and Wi-Fi: 9 AM on arrival day until an hour after checkout. */
export function codeWindow(stay: Stay, tz: string) {
  const morning = zoned(localDate(stay.startsAt, tz), REVEAL_CLOCK, tz);
  const from = new Date(Math.min(morning.getTime(), Date.parse(stay.startsAt)));
  return { from, until: new Date(Date.parse(stay.endsAt) + AFTER_CHECKOUT) };
}

export type PassState = "before" | "open" | "over";
export function passState(stay: Stay, tz: string, now = new Date()): PassState {
  const w = codeWindow(stay, tz);
  return now < w.from ? "before" : now < w.until ? "open" : "over";
}

export async function openPass(token: string, now = new Date()): Promise<{ rental: RentalConfig; stay: Stay; state: PassState } | null> {
  if (!/^[\w-]{27}$/.test(token)) return null;
  const rentals = loadRentals();
  const key = secret(rentals);
  for (const rental of rentals) {
    const { stays } = await staysFor(rental, now);
    const stay = stays.find((s) => safeEqual(token, sign(key, rental.id, s.id)));
    if (stay) return { rental, stay, state: passState(stay, rental.timezone, now) };
  }
  return null;
}
