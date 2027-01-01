#!/usr/bin/env node
// npx create-guestpassai [folder] [--no-install]
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const stop = (why) => {
  console.error(why);
  process.exit(1);
};
if (args.includes("--help") || args.includes("-h")) {
  console.log("npx create-guestpassai [folder] [--no-install]\n\nMakes a Guest Pass folder with a demo house in it. The folder is my-guest-pass unless you name one.");
  process.exit(0);
}
const odd = args.find((a) => a.startsWith("-") && a !== "--no-install");
if (odd) stop(`I don't know ${odd}. Try --help.`);
const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 18)) stop(`Guest Pass needs Node 22.18 or newer. You have ${process.versions.node}. Get it at https://nodejs.org`);

const target = path.resolve(args.find((a) => !a.startsWith("-")) ?? "my-guest-pass");
const shown = path.relative(process.cwd(), target) || ".";
if (existsSync(target) && readdirSync(target).some((f) => f !== ".git")) stop(`${shown} already has files in it. Pick another name: npx create-guestpassai my-rental`);

const template = path.join(import.meta.dirname, "template");
if (!existsSync(template)) stop("The template is missing from this copy. In the repo, run npm pack first.");
mkdirSync(target, { recursive: true });
cpSync(template, target, { recursive: true });
// npm leaves .gitignore out of packages, so it travels under another name.
renameSync(path.join(target, "_gitignore"), path.join(target, ".gitignore"));

const name = path.basename(target).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "") || "my-guest-pass";
for (const file of ["package.json", "package-lock.json"]) {
  const at = path.join(target, file);
  const json = JSON.parse(readFileSync(at, "utf8"));
  json.name = name;
  if (json.packages?.[""]) json.packages[""].name = name;
  writeFileSync(at, `${JSON.stringify(json, null, 2)}\n`);
}
const env = readFileSync(path.join(target, ".env.example"), "utf8")
  .replace(/^(GUESTPASS_SECRET|GUESTPASS_API_TOKEN|GUESTPASS_SIGNAL_SECRET|CRON_SECRET)=$/gm, (_, k) => `${k}=${randomBytes(24).toString("base64url")}`);
writeFileSync(path.join(target, ".env.local"), env, { mode: 0o600 });
console.log(`Made ${shown}, with new secrets in .env.local.`);

let installed = false;
if (!args.includes("--no-install")) {
  console.log("Installing. This takes about a minute.\n");
  installed = spawnSync("npm", ["install", "--no-fund", "--no-audit"], { cwd: target, stdio: "inherit", shell: process.platform === "win32" }).status === 0;
  if (!installed) console.error("\nThe install did not finish. Your files are fine: run npm install in the folder to try again.");
}
console.log(`
Next:
${shown === "." ? "" : `  cd ${shown.includes(" ") ? `"${shown}"` : shown}\n`}${installed ? "" : "  npm install\n"}  npm run dev

Then open http://localhost:3000 to see the demo house.
Add your own place with:  npm run add-rental -- "My place"
Open the folder in Claude Code, Cursor, VS Code or Codex and ask "Who checks in next?"`);
process.exit(args.includes("--no-install") || installed ? 0 : 1);
