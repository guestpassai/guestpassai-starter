// Builds guestpassai-mcp from the same source the starter runs, plus the demo house.
import { cpSync, copyFileSync, rmSync } from "node:fs";
import path from "node:path";
import { build } from "esbuild";

const root = path.join(import.meta.dirname, "..");
const out = path.join(root, "guestpassai-mcp");
rmSync(path.join(out, "dist"), { recursive: true, force: true });
rmSync(path.join(out, "rentals"), { recursive: true, force: true });
await build({
  entryPoints: [path.join(root, "starter/mcp/server.ts")],
  outfile: path.join(out, "dist/server.js"),
  bundle: true, platform: "node", format: "esm", target: "node22", packages: "external", logLevel: "warning",
});
cpSync(path.join(root, "starter/rentals"), path.join(out, "rentals"), { recursive: true });
copyFileSync(path.join(root, "LICENSE"), path.join(out, "LICENSE"));
