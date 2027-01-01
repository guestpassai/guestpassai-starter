import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { Client } from "@modelcontextprotocol/client";
import { getDefaultEnvironment, StdioClientTransport } from "@modelcontextprotocol/client/stdio";
import { remoteSource } from "../mcp/remote.ts";
import { houseStatus } from "../mcp/tools.ts";
import { localDate } from "../lib/time.ts";
import { folder } from "./helpers.ts";

const here = path.join(import.meta.dirname, "..");
const tz = "America/Los_Angeles";

async function connect(env: Record<string, string> = {}, cwd = here) {
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(new StdioClientTransport({ command: "node", args: [path.join(here, "mcp/server.ts")], cwd, stderr: "ignore", env: { ...getDefaultEnvironment(), ...env } }));
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const r = await client.callTool({ name, arguments: args });
    const text = (r.content as { text: string }[])[0].text;
    return { error: !!r.isError, text, data: r.structuredContent as any };
  };
  return { client, call };
}

test("the demo house over stdio", async () => {
  // Started from another folder, the way a desktop AI app does it.
  const { client, call } = await connect({}, "/");
  try {
    const { tools } = await client.listTools();
    assert.equal(tools.length, 5);
    assert.match(client.getInstructions() ?? "", /made up/);
    for (const t of tools) assert.ok(t.annotations?.readOnlyHint && t.annotations.destructiveHint === false, t.name);

    assert.deepEqual((await call("guestpass_list_rentals")).data.rentals.map((r: { id: string }) => r.id), ["harbor-loft", "lakeside-cabin"]);

    const today = localDate(new Date(), tz);
    const stays = (await call("guestpass_list_stays", { rental: "cabin" })).data;
    assert.deepEqual(stays.stays.map((s: { guest: string }) => s.guest), ["Sam", "Priya", "Jordan"]);
    assert.equal(stays.from, today);
    const page = (await call("guestpass_list_stays", { rental: "cabin", limit: 2 })).data;
    assert.equal(page.next_offset, 2);

    const tomorrow = new Date(Date.parse(today) + 86_400_000).toISOString().slice(0, 10);
    const [day] = (await call("guestpass_get_day", { rental: "Lakeside Cabin", date: tomorrow })).data.days;
    assert.equal(day.turnover, true);
    assert.equal(day.leaving[0].guest, "Sam");
    assert.equal(day.arriving[0].guest, "Priya");

    const tub = (await call("guestpass_get_guide", { rental: "lakeside", topic: "the hot tub" })).data;
    assert.match(tub.guide.sections[0].body, /102/);
    assert.equal(tub.guide.sections.length, 1);
    assert.ok(tub.other_topics.includes("Parking"));
    assert.equal((await call("guestpass_get_guide", { rental: "lakeside", topic: "rules" })).data.guide.rules.length, 3);

    const status = (await call("guestpass_get_house_status", { rental: "lakeside" })).data;
    assert.deepEqual(status.needs_a_look.map((s: { device: string }) => s.device), ["Shed sensor"]);
    assert.equal(status.latest_by_device.find((s: { device: string }) => s.device === "Front door").kind, "door_closed");

    // Mistakes come back as words the model can act on.
    const which = await call("guestpass_get_guide", {});
    assert.ok(which.error && /harbor-loft, lakeside-cabin/.test(which.text));
    assert.match((await call("guestpass_list_stays", { rental: "castle" })).text, /No rental matches/);
    assert.ok((await call("guestpass_list_stays", { from: "Friday" })).error);
  } finally {
    await client.close();
  }
});

test("no tool gives out a code, password, phone or calendar link", async () => {
  const dir = folder({ cabin: {
    name: "Cabin", timezone: tz, doorCode: "env:CODE", host: { name: "Robin", phone: "+15035550199" },
    wifi: { name: "SecretNet", password: "pw-secret-1" }, calendars: [{ type: "airbnb", url: "http://private-link.example.com/x.ics" }, { type: "other", url: "demo" }], rules: ["No shoes."],
  } });
  const { client, call } = await connect({ GUESTPASS_DIR: dir, CODE: "77441" });
  try {
    assert.doesNotMatch(client.getInstructions() ?? "", /made up/);
    let all = "";
    for (const [name, args] of [["guestpass_list_rentals", {}], ["guestpass_list_stays", {}], ["guestpass_get_day", {}], ["guestpass_get_guide", {}], ["guestpass_get_house_status", {}]] as const) all += (await call(name, args)).text;
    assert.doesNotMatch(all, /77441|5550199|SecretNet|pw-secret-1|private-link/);
    assert.match(all, /airbnb calendar: The calendar link should start with https/, "a broken calendar must be reported");
    assert.match(all, /No sensor has reported yet/);
  } finally {
    await client.close();
  }
});

test("reading another install: token, missing rental, refused token, plain http", async () => {
  const seen: Request[] = [];
  const answers: Record<string, () => Response> = {
    "/api/v1/stays": () => Response.json({ stays: [], problems: ["Cabin: no answer"] }),
    "/api/v1/rentals": () => new Response("", { status: 401 }),
    "/api/v1/rentals/x/guide": () => new Response("", { status: 404 }),
    "/api/v1/rentals/y/guide": () => Response.json({ hello: 1 }),
  };
  const f = (async (u: URL, init: RequestInit) => { seen.push(new Request(u, init)); return answers[u.pathname](); }) as unknown as typeof fetch;
  const s = remoteSource("https://guest.example.com", "tok", f);
  assert.deepEqual(await s.stays({ from: "2027-01-01", to: "2027-01-02" }), { stays: [], problems: ["Cabin: no answer"] });
  assert.equal(seen[0].headers.get("authorization"), "Bearer tok");
  assert.equal(seen[0].url, "https://guest.example.com/api/v1/stays?from=2027-01-01&to=2027-01-02");
  assert.equal(await s.guide("x"), null);
  await assert.rejects(s.guide("y"), /does not understand/);
  await assert.rejects(s.rentals(), /turned down the token/);
  assert.throws(() => remoteSource("http://guest.example.com", "tok"), /https/);
});

test("house status: an old alarm stays visible for a day, a device back online does not", () => {
  const now = new Date("2027-01-02T00:00:00Z");
  const s = (id: string, kind: any, at: string, device: string) => ({ id, kind, at, device, value: null });
  const look = (...signals: any[]) => houseStatus(signals, now).look.map((x) => x.id);
  assert.deepEqual(look(s("1", "water_leak", "2027-01-01T20:00:00Z", "Sink"), s("2", "temperature", "2027-01-01T21:00:00Z", "Sink")), ["1"]);
  assert.deepEqual(look(s("1", "device_offline", "2027-01-01T20:00:00Z", "Hub"), s("2", "device_online", "2027-01-01T21:00:00Z", "Hub")), []);
});
