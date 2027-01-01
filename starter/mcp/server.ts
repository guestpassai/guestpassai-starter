#!/usr/bin/env node
/**
 * The Guest Pass MCP server, over stdio. Read-only.
 *
 *   node mcp/server.ts                       this folder's rentals
 *   GUESTPASS_URL + GUESTPASS_TOKEN          a deployed starter or builder kit
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { localSource } from "../lib/read.ts";
import { isDemo, loadRentals } from "../lib/rentals.ts";
import { remoteSource } from "./remote.ts";
import { createServer } from "./tools.ts";

const { GUESTPASS_URL: url, GUESTPASS_TOKEN: token } = process.env;
try {
  if (url && !token) throw new Error("GUESTPASS_URL is set but GUESTPASS_TOKEN is not.");
  if (!url) {
    // An AI app may start this from any folder. Look beside this file first, which also covers the packaged demo house.
    const beside = path.join(import.meta.dirname, "..");
    if (!process.env.GUESTPASS_DIR) process.env.GUESTPASS_DIR = existsSync(path.join(process.cwd(), "rentals")) ? process.cwd() : beside;
    const env = path.join(process.env.GUESTPASS_DIR, ".env.local");
    if (existsSync(env)) process.loadEnvFile(env);
  }
  const source = url && token ? remoteSource(url, token) : localSource;
  const demo = !url && isDemo(loadRentals()); // Also stops here, in plain words, when a rental file needs a fix.
  serveStdio(() => createServer(source, { demo }));
  // stdout carries the protocol, so notes go to stderr.
  console.error(`Guest Pass MCP server ready, reading ${url ? new URL(url).host : process.env.GUESTPASS_DIR}`);
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
