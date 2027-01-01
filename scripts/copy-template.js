// Copies starter/ into create-guestpassai/template/, leaving out anything private or built.
import { cpSync, copyFileSync, renameSync, rmSync } from "node:fs";
import path from "node:path";

const root = path.join(import.meta.dirname, "..");
const from = path.join(root, "starter");
const to = path.join(root, "create-guestpassai", "template");
const SKIP = new Set(["node_modules", ".next", "data", "next-env.d.ts", ".DS_Store"]);
rmSync(to, { recursive: true, force: true });
cpSync(from, to, {
  recursive: true,
  filter: (src) => {
    const name = path.basename(src);
    return !(SKIP.has(name) || name.endsWith(".log") || name.endsWith(".tsbuildinfo") || (name.startsWith(".env") && name !== ".env.example"));
  },
});
renameSync(path.join(to, ".gitignore"), path.join(to, "_gitignore"));
copyFileSync(path.join(root, "LICENSE"), path.join(to, "LICENSE"));
