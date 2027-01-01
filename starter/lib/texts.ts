/**
 * The three guest texts. The starter writes them and you send them, from your
 * phone or the booking site's chat. It has no way to text anyone by itself.
 * None of them holds the door code: that stays on the guest page.
 */
import type { RentalConfig, Stay, TEXT_KINDS } from "./schema.ts";
import { shortDate, shortTime, type Lang } from "./time.ts";

export type TextKind = (typeof TEXT_KINDS)[number];

export const DEFAULT_TEXTS: Record<Lang, Record<TextKind, string>> = {
  en: {
    before: "Hi {guest}, your stay at {home} is {dates}. Everything you need is on your page: {link}",
    arrival: "Hi {guest}, {home} is ready for you from {checkin} today. Your door code and Wi-Fi are on your page: {link}",
    checkout: "Hi {guest}, checkout is at {checkout} today. The short checkout list is on your page: {link} Thank you for staying!",
  },
  es: {
    before: "Hola {guest}, tu estadía en {home} es del {dates}. Todo lo que necesitas está en tu página: {link}",
    arrival: "Hola {guest}, {home} está listo para ti hoy desde las {checkin}. El código de la puerta y el Wi-Fi están en tu página: {link}",
    checkout: "Hola {guest}, la salida es hoy a las {checkout}. La lista de salida está en tu página: {link} ¡Gracias por tu visita!",
  },
};

export function guestText(kind: TextKind, rental: RentalConfig, stay: Stay, link: string, lang: Lang = "en"): string {
  const tz = rental.timezone;
  const fill: Record<string, string> = {
    guest: stay.guestFirstName ?? "",
    home: rental.name,
    host: rental.host.name ?? "",
    dates: `${shortDate(stay.startsAt, tz, lang)} ${lang === "es" ? "al" : "to"} ${shortDate(stay.endsAt, tz, lang)}`,
    checkin: shortTime(stay.startsAt, tz, lang),
    checkout: shortTime(stay.endsAt, tz, lang),
    link,
  };
  return (rental.texts?.[lang]?.[kind] ?? DEFAULT_TEXTS[lang][kind])
    .replace(/\{(\w+)\}/g, (all, k: string) => fill[k] ?? all)
    .replace(/ +([,.!?])/g, "$1")
    .replace(/ {2,}/g, " ")
    .trim();
}
