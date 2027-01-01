/**
 * The MCP server's five tools. All of them only read. There is no tool that
 * texts a guest, makes a door code or touches a device, and none returns a
 * phone number, email, door code or Wi-Fi password.
 */
import { McpServer, type CallToolResult } from "@modelcontextprotocol/server";
import * as z from "zod/v4";
import type { Source } from "../lib/read.ts";
import { CHANNELS, GuideSchema, RentalSchema, SIGNAL_KINDS, type Rental, type Signal, type Stay } from "../lib/schema.ts";
import { addDays, fullTime, localDate } from "../lib/time.ts";

const READ_ONLY = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const date = z.iso.date().describe("YYYY-MM-DD, in the rental's own time zone");
const rentalArg = z.string().min(1).max(100).describe("A rental's id or name, from guestpass_list_rentals");

const StayOut = z.object({
  id: z.string(),
  rental_id: z.string(),
  rental: z.string(),
  guest: z.string().nullable().describe("First name, or null when the calendar has no names"),
  guests: z.number().nullable().describe("How many people, or null when not known"),
  check_in: z.string().describe("Local time at the rental"),
  check_out: z.string().describe("Local time at the rental"),
  check_in_date: z.string(),
  check_out_date: z.string(),
  nights: z.number(),
  booked_on: z.enum(CHANNELS),
});
const problemsOut = z.array(z.string()).describe("Setup problems. If one is about a calendar, stays may be missing: say so.");

const stayOut = (s: Stay, r: Rental): z.infer<typeof StayOut> => ({
  id: s.id, rental_id: r.id, rental: r.name, guest: s.guestFirstName, guests: s.guestCount,
  check_in: fullTime(s.startsAt, r.timezone), check_out: fullTime(s.endsAt, r.timezone),
  check_in_date: localDate(s.startsAt, r.timezone), check_out_date: localDate(s.endsAt, r.timezone),
  nights: s.nights, booked_on: s.channel,
});

const json = (data: Record<string, unknown>): CallToolResult => ({ content: [{ type: "text", text: JSON.stringify(data, null, 2) }], structuredContent: data });

const URGENT = new Set<Signal["kind"]>(["smoke", "water_leak", "freeze", "tamper", "device_offline"]);
const URGENT_FOR = 24 * 3_600_000;

/** The latest word from each device, and which of them need a person to look. */
export function houseStatus(signals: Signal[], now = new Date()) {
  const latest = new Map<string, Signal>();
  for (const s of [...signals].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))) if (!latest.has(s.device)) latest.set(s.device, s);
  const devices = [...latest.values()];
  // A leak or smoke alarm stays on the list for a day even if the same device has since said something calmer.
  const look = signals.filter((s) => URGENT.has(s.kind) && (latest.get(s.device) === s || (s.kind !== "device_offline" && now.getTime() - Date.parse(s.at) < URGENT_FOR)));
  return { devices, look };
}

export const VERSION = "0.1.0";

export function createServer(source: Source, { demo = false, now = () => new Date() }: { demo?: boolean; now?: () => Date } = {}): McpServer {
  const server = new McpServer({ name: "guestpassai-mcp", version: VERSION }, {
    instructions: `${demo ? "This is the demo: the homes, guests and sensors are made up, so say so when you answer. " : ""}Read-only access to a short-term rental host's Guest Pass: who is staying when, the house guide, and what the house sensors last said. It can't message guests, change bookings, or control locks and devices. Times are local to each rental.`,
  });

  async function pick(name: string | undefined): Promise<Rental[]> {
    const all = await source.rentals();
    if (!name) return all;
    const want = name.trim().toLowerCase();
    const hit = all.filter((r) => r.id === want || r.name.toLowerCase() === want);
    const found = hit.length ? hit : all.filter((r) => r.name.toLowerCase().includes(want));
    if (found.length === 1) return found;
    const list = all.map((r) => `${r.id} (${r.name})`).join(", ") || "none yet";
    throw new Error(`${found.length ? "More than one rental matches" : "No rental matches"} "${name}". Rentals: ${list}.`);
  }
  async function one(name: string | undefined): Promise<Rental> {
    const found = await pick(name);
    if (found.length === 1) return found[0];
    throw new Error(found.length ? `Say which rental: ${found.map((r) => r.id).join(", ")}.` : "No rentals are set up yet.");
  }

  server.registerTool("guestpass_list_rentals", {
    title: "List rentals",
    description: "List the host's rentals with their time zone, check-in and checkout times, and guest limit. Start here when a question names a rental you have not seen.",
    inputSchema: z.strictObject({}),
    outputSchema: z.object({ rentals: z.array(RentalSchema) }),
    annotations: READ_ONLY,
  }, async () => json({ rentals: await source.rentals() }));

  server.registerTool("guestpass_list_stays", {
    title: "List stays",
    description: `List guest stays that touch a range of dates, soonest first. Without dates it covers today and the next 30 days.

Examples:
  - "Who checks in Friday?" -> from and to both set to that Friday, then look at check_in_date
  - "Is the cabin free next weekend?" -> rental="cabin", from=Friday, to=Sunday; no stays and no problems means free
For one day's arrivals, departures and same-day turnovers, guestpass_get_day is simpler.`,
    inputSchema: z.strictObject({
      rental: rentalArg.optional(),
      from: date.optional(),
      to: date.optional(),
      limit: z.number().int().min(1).max(100).default(25),
      offset: z.number().int().min(0).default(0),
    }),
    outputSchema: z.object({ from: z.string(), to: z.string(), total: z.number(), stays: z.array(StayOut), next_offset: z.number().optional(), problems: problemsOut }),
    annotations: READ_ONLY,
  }, async ({ rental, from, to, limit, offset }) => {
    const rentals = await pick(rental);
    const start = from ?? (to && to < localDate(now(), rentals[0]?.timezone ?? "UTC") ? to : localDate(now(), rentals[0]?.timezone ?? "UTC"));
    const end = to ?? addDays(start, 30);
    if (end < start) throw new Error("`to` is before `from`. Swap them.");
    const { stays, problems } = await source.stays({ from: start, to: end, rental: rental ? rentals[0].id : undefined });
    const byId = new Map(rentals.map((r) => [r.id, r]));
    const all = stays.flatMap((s) => { const r = byId.get(s.rentalId); return r ? [stayOut(s, r)] : []; });
    const page = all.slice(offset, offset + limit);
    return json({ from: start, to: end, total: all.length, stays: page, ...(offset + page.length < all.length ? { next_offset: offset + page.length } : {}), problems });
  });

  const Day = z.object({
    rental_id: z.string(), rental: z.string(), date: z.string(),
    arriving: z.array(StayOut), leaving: z.array(StayOut), staying: z.array(StayOut).describe("In the house all day, neither arriving nor leaving"),
    turnover: z.boolean().describe("One group leaves and another arrives the same day"),
    empty: z.boolean().describe("Nobody arrives, leaves or stays"),
  });
  server.registerTool("guestpass_get_day", {
    title: "One day at the rentals",
    description: "What happens on one day at each rental: who arrives, who leaves, who is staying, and whether there is a same-day turnover to clean for. Without a date it is today at each rental.",
    inputSchema: z.strictObject({ date: date.optional(), rental: rentalArg.optional() }),
    outputSchema: z.object({ days: z.array(Day), problems: problemsOut }),
    annotations: READ_ONLY,
  }, async ({ date: day, rental }) => {
    const problems: string[] = [];
    const days = await Promise.all((await pick(rental)).map(async (r): Promise<z.infer<typeof Day>> => {
      const d = day ?? localDate(now(), r.timezone);
      const got = await source.stays({ from: d, to: d, rental: r.id });
      problems.push(...got.problems);
      const stays = got.stays.map((s) => stayOut(s, r));
      const arriving = stays.filter((s) => s.check_in_date === d);
      const leaving = stays.filter((s) => s.check_out_date === d);
      return {
        rental_id: r.id, rental: r.name, date: d, arriving, leaving,
        staying: stays.filter((s) => s.check_in_date < d && s.check_out_date > d),
        turnover: arriving.length > 0 && leaving.length > 0, empty: !stays.length,
      };
    }));
    return json({ days, problems });
  });

  server.registerTool("guestpass_get_guide", {
    title: "House guide",
    description: `Read a rental's house guide: how things work, house rules, and the checkout list. Give a topic to get only the parts that mention it.

Examples:
  - "How does the hot tub work at the cabin?" -> rental="cabin", topic="hot tub"
  - "What are the house rules?" -> topic="rules"
The guide has no door code or Wi-Fi password. Guests see those on their own page.`,
    inputSchema: z.strictObject({
      rental: rentalArg.optional().describe("Can be left out when there is only one rental"),
      topic: z.string().min(2).max(100).optional().describe("A word or two, like hot tub, trash, parking, rules or checkout"),
    }),
    outputSchema: z.object({ rental: z.string(), guide: GuideSchema, other_topics: z.array(z.string()).describe("Sections left out because they did not match the topic") }),
    annotations: READ_ONLY,
  }, async ({ rental, topic }) => {
    const r = await one(rental);
    const guide = await source.guide(r.id);
    if (!guide) throw new Error(`${r.name} has no guide.`);
    if (!topic) return json({ rental: r.name, guide, other_topics: [] });
    const plain = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ");
    const words = plain(topic).split(" ").filter((w) => w.length > 1 && !["the", "how", "does", "do", "is", "at", "to", "of"].includes(w)).map((w) => w.replace(/s$/, ""));
    const has = (text: string) => words.length > 0 && words.every((w) => plain(text).includes(w));
    const sections = guide.sections.filter((s) => has(`${s.title} ${s.body}`));
    const rules = has("house rules") ? guide.rules : guide.rules.filter(has);
    const checkoutSteps = has("checkout check out list steps") ? guide.checkoutSteps : guide.checkoutSteps.filter(has);
    return json({ rental: r.name, guide: { ...guide, rules, checkoutSteps, sections }, other_topics: guide.sections.filter((s) => !sections.includes(s)).map((s) => s.title) });
  });

  const SignalOut = z.object({ device: z.string(), kind: z.enum(SIGNAL_KINDS), value: z.number().nullable(), at: z.string().describe("Local time at the rental") });
  server.registerTool("guestpass_get_house_status", {
    title: "House status",
    description: "What a rental's sensors last said: doors, noise, temperature, leaks, smoke, and devices that went offline. needs_a_look lists leaks, smoke, freezing, tampering and offline devices. Sensors only report changes, so an old reading is the last one known, not proof that nothing has changed.",
    inputSchema: z.strictObject({ rental: rentalArg.optional().describe("Can be left out when there is only one rental") }),
    outputSchema: z.object({ rental: z.string(), needs_a_look: z.array(SignalOut), latest_by_device: z.array(SignalOut), note: z.string().optional() }),
    annotations: READ_ONLY,
  }, async ({ rental }) => {
    const r = await one(rental);
    const signals = await source.signals(r.id, 200);
    if (!signals) throw new Error(`${r.name} has no sensor history.`);
    const out = (s: Signal) => ({ device: s.device, kind: s.kind, value: s.value, at: fullTime(s.at, r.timezone) });
    const { devices, look } = houseStatus(signals, now());
    return json({
      rental: r.name, needs_a_look: look.map(out), latest_by_device: devices.map(out),
      ...(signals.length ? {} : { note: "No sensor has reported yet, so the state of the house is not known." }),
    });
  });

  return server;
}
