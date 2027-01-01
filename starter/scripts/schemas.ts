/** Writes schemas/*.json from lib/schema.ts. `--check` only says whether they are up to date. */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import * as z from "zod/v4";
import * as s from "../lib/schema.ts";

const dir = path.join(import.meta.dirname, "..", "schemas");
const files: [string, z.ZodType, "input" | "output"][] = [
  ["rental-file", s.RentalFileSchema, "input"],
  ["signal-input", s.SignalInputSchema, "input"],
  ["stay-event", s.StayEventSchema, "output"],
  ["api-rentals", s.RentalsResponse, "output"],
  ["api-stays", s.StaysResponse, "output"],
  ["api-guide", s.GuideResponse, "output"],
  ["api-signals", s.SignalsResponse, "output"],
];
let stale = 0;
for (const [name, schema, io] of files) {
  const text = `${JSON.stringify({ title: name, ...z.toJSONSchema(schema, { io, unrepresentable: "any" }) }, null, 2)}\n`;
  const file = path.join(dir, `${name}.schema.json`);
  if (!process.argv.includes("--check")) writeFileSync(file, text);
  else if (readFileSync(file, "utf8") !== text) {
    stale++;
    console.error(`${name}.schema.json is out of date. Run npm run schemas.`);
  }
}
process.exit(stale ? 1 : 0);
