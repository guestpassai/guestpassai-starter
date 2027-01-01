// The checks this repo must pass before anything is published: licenses, brand, and no private details.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const bad = [];

// Every dependency, by its license. Nothing GPL or AGPL.
const OK = /^(MIT|MIT-0|ISC|0BSD|Apache-2\.0|BSD-[23]-Clause|BlueOak-1\.0\.0|CC0-1\.0|Unlicense|Python-2\.0)$/;
const KNOWN = {
  "caniuse-lite": "CC-BY-4.0", // Browser data Next.js reads at build time. Needs credit only.
};
const lock = JSON.parse(readFileSync(path.join(root, "starter/package-lock.json"), "utf8"));
for (const [at, p] of Object.entries(lock.packages)) {
  if (!at) continue;
  const name = at.split("node_modules/").pop();
  const license = p.license ?? "none given";
  // Next.js's own optional picture library. npm fetches it on the user's machine; we never ship it.
  if (name.startsWith("@img/") && p.optional) continue;
  if (!license.replace(/[()]/g, "").split(/ OR /).some((l) => l.split(" AND ").every((x) => OK.test(x))) && KNOWN[name] !== license) bad.push(`${name}: license ${license}`);
}

const files = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: root, encoding: "utf8" }).split("\n")
  .filter((f) => f && existsSync(path.join(root, f)) && !/package-lock\.json$|^LICENSE$|^scripts\/gate\.js$/.test(f));
for (const f of files) {
  const text = readFileSync(path.join(root, f), "utf8");
  for (const [all, , host] of text.matchAll(/\b([\w.+-]+)@([\w-]+(?:\.[\w-]+)*\.[a-z]{2,})\b/gi)) {
    if (!/(^|\.)example\.com$/i.test(host) && !["support@homefield.tv", "a@airbnb.com"].includes(all)) bad.push(`${f}: an email address at ${host}`);
  }
  for (const [m] of text.matchAll(/(?:\+1)?[\s(]?\b[2-9]\d{2}\)?[ .-]?\d{3}[ .-]?\d{4}\b/g)) {
    if (!/555.?01\d\d/.test(m)) bad.push(`${f}: phone number ${m.trim()}`);
  }
  if (/\bRing\b/.test(text) && !/Not affiliated with Ring\./.test(text)) bad.push(`${f}: says Ring without "Not affiliated with Ring."`);
}
// The MCP registry refuses a listing that doesn't match its npm package.
const [pkg, listing] = ["package.json", "server.json"].map((f) => JSON.parse(readFileSync(path.join(root, "guestpassai-mcp", f), "utf8")));
if (listing.name !== pkg.mcpName || listing.packages[0].identifier !== pkg.name || [listing.version, listing.packages[0].version].some((v) => v !== pkg.version)) bad.push("guestpassai-mcp/server.json does not match package.json");

if (bad.length) {
  console.error(bad.join("\n"));
  process.exit(1);
}
console.log(`Gate: ${Object.keys(lock.packages).length - 1} dependencies and ${files.length} files are clean.`);
