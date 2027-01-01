// Installs both packages the way a stranger would: packed, into an empty folder, then used.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const win = process.platform === "win32";
const npm = (args, cwd) => execFileSync("npm", args, { cwd, encoding: "utf8", shell: win, stdio: ["ignore", "pipe", "inherit"] });
const box = mkdtempSync(path.join(tmpdir(), "guestpass-cold-"));
const started = Date.now();
const pack = (name) => {
  npm(["pack", "--pack-destination", box], path.join(root, name));
  return path.join(box, readdirSync(box).find((f) => f.startsWith(name)));
};

npm(["init", "-y"], box);
npm(["install", "--no-fund", "--no-audit", pack("create-guestpassai"), pack("guestpassai-mcp")], box);
execFileSync("node", [path.join(box, "node_modules/create-guestpassai/index.js"), "cabin"], { cwd: box, stdio: "inherit" });
const app = path.join(box, "cabin");
for (const f of [".gitignore", ".env.local", ".mcp.json", ".cursor/mcp.json", ".vscode/mcp.json", ".codex/config.toml", "AGENTS.md", "LICENSE", ".claude/skills/guest-pass/SKILL.md"]) assert.ok(existsSync(path.join(app, f)), `${f} is missing`);
assert.match(readFileSync(path.join(app, ".env.local"), "utf8"), /^GUESTPASS_SECRET=.{20,}$/m);
console.log(npm(["run", "check"], app));
npm(["run", "build"], app);

const PORT = "3917";
const server = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", PORT], { cwd: app, stdio: "ignore" });
try {
  let html = "";
  for (let i = 0; i < 60 && !html; i++) {
    html = await fetch(`http://localhost:${PORT}/`).then((r) => r.text(), () => "");
    if (!html) await new Promise((r) => setTimeout(r, 500));
  }
  assert.match(html, /Lakeside Cabin/);
  const link = html.match(/\/g\/[\w-]{27}/)?.[0];
  assert.ok(link, "no guest link on the owner page");
  assert.match(await (await fetch(`http://localhost:${PORT}${link}`)).text(), /Door code/);
  console.log("Owner page and guest page answer.");
} finally {
  server.kill();
}

// The packaged MCP server, one real question over stdio.
const mcp = spawn("node", [path.join(box, "node_modules/guestpassai-mcp/dist/server.js")], { cwd: box, stdio: ["pipe", "pipe", "inherit"] });
const say = (m) => mcp.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...m })}\n`);
const reply = await new Promise((resolve, reject) => {
  let text = "";
  setTimeout(() => reject(new Error("The MCP server did not answer.")), 15_000).unref();
  mcp.stdout.on("data", (d) => {
    text += d;
    const hit = text.split("\n").filter(Boolean).slice(0, text.endsWith("\n") ? undefined : -1).map((l) => JSON.parse(l)).find((m) => m.id === 2);
    if (hit) resolve(hit);
  });
  say({ id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "cold", version: "1" } } });
  say({ method: "notifications/initialized" });
  say({ id: 2, method: "tools/call", params: { name: "guestpass_list_rentals", arguments: {} } });
});
mcp.kill();
assert.equal(reply.result.structuredContent.rentals.length, 2);
console.log(`MCP package answers. Cold install, build and run: ${Math.round((Date.now() - started) / 1000)} seconds.`);
