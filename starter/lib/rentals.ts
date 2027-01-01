/** Loads rentals/*.json. The file name is the rental's id. */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { RentalFileSchema, type RentalConfig } from "./schema.ts";

/** The starter's folder. GUESTPASS_DIR points somewhere else, and the tests use it. */
export const root = () => process.env.GUESTPASS_DIR || process.cwd();

export class SetupError extends Error {}

export function parseRental(id: string, text: string, env: Record<string, string | undefined> = process.env): RentalConfig {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (e) {
    throw new SetupError(`rentals/${id}.json is not valid JSON: ${(e as Error).message}`);
  }
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(id)) throw new SetupError(`rentals/${id}.json: name the file with lowercase letters, numbers and dashes.`);
  const missing: string[] = [];
  const parsed = RentalFileSchema.safeParse(json);
  if (!parsed.success) {
    const why = parsed.error.issues.map((i) => `${i.path.join(".") || "file"}: ${i.message}`).join("; ");
    throw new SetupError(`rentals/${id}.json needs a fix. ${why}`);
  }
  const look = (v: string | undefined): string | undefined => {
    if (!v?.startsWith("env:")) return v;
    const name = v.slice(4).trim();
    if (!env[name]) missing.push(name);
    return env[name] || undefined;
  };
  const r = parsed.data;
  const password = look(r.wifi?.password);
  return {
    ...r,
    id,
    host: { ...r.host, phone: look(r.host.phone) },
    // A missing value drops the card instead of showing a guest "env:NAME".
    wifi: r.wifi && password ? { ...r.wifi, password } : undefined,
    doorCode: look(r.doorCode),
    calendars: r.calendars.flatMap((c) => { const url = look(c.url); return url ? [{ ...c, url }] : []; }),
    send: r.send.flatMap((s) => { const url = look(s.url); return url ? [{ ...s, url, secret: look(s.secret) }] : []; }),
    missing,
  };
}

export function loadRentals(): RentalConfig[] {
  const dir = path.join(/* turbopackIgnore: true */ root(), "rentals");
  let files: string[];
  try {
    files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  } catch {
    throw new SetupError("No rentals folder here. Run this from your Guest Pass folder, or set GUESTPASS_DIR to it.");
  }
  return files.map((f) => parseRental(f.slice(0, -5), readFileSync(path.join(dir, f), "utf8")));
}

export const findRental = (id: string) => loadRentals().find((r) => r.id === id);

/** True while every rental is the made-up demo kind, when nothing needs a password yet. */
export const isDemo = (rentals: RentalConfig[]) => rentals.every((r) => r.calendars.length > 0 && !r.missing.length && r.calendars.every((c) => c.url === "demo"));
