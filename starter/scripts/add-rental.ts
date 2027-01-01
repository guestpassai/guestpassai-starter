/** npm run add-rental -- "Beach House" [America/New_York] */
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { parseRental } from "../lib/rentals.ts";

const here = path.join(import.meta.dirname, "..");
const [name, tz = Intl.DateTimeFormat().resolvedOptions().timeZone] = process.argv.slice(2);
const id = (name ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
if (!id) {
  console.error('Give it a name: npm run add-rental -- "Beach House"');
  process.exit(1);
}
const file = path.join(here, "rentals", `${id}.json`);
if (existsSync(file)) {
  console.error(`rentals/${id}.json is already there. Nothing changed.`);
  process.exit(1);
}
const KEY = id.replaceAll("-", "_").toUpperCase();
const json = JSON.parse(readFileSync(path.join(here, "templates", "rental.json"), "utf8").replaceAll("RENTAL_KEY", KEY)) as Record<string, unknown>;
const text = `${JSON.stringify({ ...json, name, timezone: tz }, null, 2)}\n`;
try {
  parseRental(id, text, {});
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
writeFileSync(file, text);

const env = path.join(here, ".env.local");
const had = existsSync(env) ? readFileSync(env, "utf8") : "";
// A real rental needs a locked owner page, so make a password the first time.
const password = /^OWNER_PASSWORD=./m.test(had) ? null : randomBytes(9).toString("base64url");
const base = password ? had.replace(/^OWNER_PASSWORD=.*\n?/m, "") : had;
writeFileSync(env, `${base}${base && !base.endsWith("\n") ? "\n" : ""}${password ? `OWNER_PASSWORD=${password}\n` : ""}`, { mode: 0o600 });
appendFileSync(env, `\n# ${name}\n${["CALENDAR", "WIFI_PASSWORD", "DOOR_CODE"].map((k) => `${KEY}_${k}=`).join("\n")}\n`);

console.log(`Made rentals/${id}.json.

Next:
  1. Open .env.local and fill in ${KEY}_CALENDAR, ${KEY}_WIFI_PASSWORD and ${KEY}_DOOR_CODE.
  2. Put your own rules and guide in rentals/${id}.json.
  3. Delete the demo rentals you don't want from rentals/.
  4. Run npm run check.${password ? `\n\nYour owner page is now locked. The password is OWNER_PASSWORD in .env.local (any user name works).` : ""}`);
