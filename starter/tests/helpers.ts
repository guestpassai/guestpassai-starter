import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseRental } from "../lib/rentals.ts";

export const rental = (over: object = {}, env = {}) =>
  parseRental("cabin", JSON.stringify({ name: "Cabin", timezone: "America/Los_Angeles", ...over }), env);

/** A throwaway Guest Pass folder, used as the current one. */
export function folder(rentals: Record<string, object>): string {
  const dir = mkdtempSync(path.join(tmpdir(), "gp-"));
  mkdirSync(path.join(dir, "rentals"));
  for (const [id, r] of Object.entries(rentals)) writeFileSync(path.join(dir, "rentals", `${id}.json`), JSON.stringify(r));
  process.env.GUESTPASS_DIR = dir;
  return dir;
}

export const ics = (...events: string[]) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${events.map((e) => `BEGIN:VEVENT\r\n${e}\r\nEND:VEVENT\r\n`).join("")}END:VCALENDAR\r\n`;
