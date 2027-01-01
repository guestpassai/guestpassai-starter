import assert from "node:assert/strict";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { after, test } from "node:test";
import { dueEvents, tick } from "../lib/events.ts";
import { codeWindow, openPass, passState, passToken } from "../lib/pass.ts";
import { loadRentals, SetupError } from "../lib/rentals.ts";
import { RentalFileSchema, StayEventSchema, type Stay } from "../lib/schema.ts";
import { sign, verify } from "../lib/signature.ts";
import { staysFor } from "../lib/stays.ts";
import { fileStore, supabaseStore } from "../lib/store.ts";
import { guestText } from "../lib/texts.ts";
import { folder, rental } from "./helpers.ts";

const tz = "America/Los_Angeles";
const stay: Stay = { id: "abc", rentalId: "cabin", startsAt: "2027-01-09T00:00:00.000Z", endsAt: "2027-01-10T18:00:00.000Z", nights: 2, guestFirstName: "Sam", guestCount: 4, channel: "airbnb" };
const DEMO = { name: "Cabin", timezone: tz, calendars: [{ type: "other", url: "demo" }] };
const before = { ...process.env };
after(() => { process.env = before; });

test("the door code window: 9 AM on arrival day to an hour after checkout", () => {
  const w = codeWindow(stay, tz);
  assert.equal(w.from.toISOString(), "2027-01-08T17:00:00.000Z");
  assert.equal(w.until.toISOString(), "2027-01-10T19:00:00.000Z");
  assert.equal(passState(stay, tz, new Date("2027-01-08T16:59:59Z")), "before");
  assert.equal(passState(stay, tz, new Date("2027-01-08T17:00:00Z")), "open");
  assert.equal(passState(stay, tz, new Date("2027-01-10T19:00:00Z")), "over");
});

test("a link opens its own stay only, and a real calendar needs a real secret", async () => {
  delete process.env.GUESTPASS_SECRET;
  folder({ cabin: DEMO });
  const [r] = loadRentals();
  const { stays } = await staysFor(r);
  const token = passToken(stays[0]);
  assert.equal((await openPass(token))?.stay.id, stays[0].id);
  assert.notEqual(token, passToken(stays[1]));
  assert.equal(await openPass(`${token.slice(0, -1)}${token.endsWith("A") ? "B" : "A"}`), null);
  folder({ cabin: { ...DEMO, calendars: [{ type: "airbnb", url: "https://example.com/a.ics" }] } });
  assert.throws(() => passToken(stays[0]), SetupError);
  folder({ cabin: { ...DEMO, calendars: [] } });
  assert.throws(() => passToken(stays[0]), SetupError);
});

test("env: values are looked up, and a missing one hides the card instead of leaking its name", () => {
  const file = { wifi: { name: "Net", password: "env:WIFI" }, doorCode: "env:CODE" };
  assert.equal(rental(file, { WIFI: "hunter", CODE: "1234" }).doorCode, "1234");
  const r = rental(file);
  assert.equal(r.wifi, undefined);
  assert.equal(r.doorCode, undefined);
  assert.deepEqual(r.missing, ["WIFI", "CODE"]);
  assert.throws(() => rental({ timezone: "Mars/Base" }), /time zone/);
  assert.throws(() => rental({ chekIn: "16:00" }), /chekIn/);
});

test("texts fill in, read well without a name, and never hold the door code", () => {
  const r = rental({ doorCode: "9371", texts: { en: { arrival: "Welcome {guest}! {checkin}" } } });
  assert.equal(guestText("before", r, stay, "https://x.test/g/1"), "Hi Sam, your stay at Cabin is Jan 8 to Jan 10. Everything you need is on your page: https://x.test/g/1");
  assert.match(guestText("before", r, { ...stay, guestFirstName: null }, "L"), /^Hi, your stay/);
  assert.equal(guestText("arrival", r, stay, "L"), "Welcome Sam! 4:00 PM");
  for (const lang of ["en", "es"] as const) for (const k of ["before", "arrival", "checkout"] as const) assert.doesNotMatch(guestText(k, r, stay, "L", lang), /9371|\{/);
});

test("signatures: right one passes; changed body, wrong secret and old ones don't", () => {
  const t = Date.parse("2027-01-01T00:00:00Z");
  const h = sign("{}", "s3cret", t);
  assert.ok(verify("{}", "s3cret", h, t + 299_000));
  assert.ok(!verify("{ }", "s3cret", h, t));
  assert.ok(!verify("{}", "other", h, t));
  assert.ok(!verify("{}", "s3cret", h, t + 301_000));
  assert.ok(!verify("{}", "s3cret", null, t));
});

test("events come due once each and are dropped after six hours", () => {
  const r = rental();
  const types = (iso: string) => dueEvents(r, [stay], new Date(iso)).map((e) => StayEventSchema.parse(e).type);
  assert.deepEqual(types("2027-01-08T16:59:00Z"), []);
  assert.deepEqual(types("2027-01-08T17:00:00Z"), ["stay.arrival_day"]);
  assert.deepEqual(types("2027-01-09T00:05:00Z"), ["stay.started"]);
  assert.deepEqual(types("2027-01-10T18:10:00Z"), ["stay.ended"]);
  assert.deepEqual(types("2027-01-11T01:00:00Z"), []);
});

test("tick: the sandbox sends nothing; off, each target gets each event once and a failure is retried", async () => {
  const hits: { url?: string; sig?: string; body: string }[] = [];
  let status = 500;
  const server = createServer((req: IncomingMessage, res) => {
    let body = "";
    req.on("data", (d) => (body += d)).on("end", () => {
      hits.push({ url: req.url, sig: req.headers["x-guestpass-signature"] as string, body });
      res.writeHead(status).end();
    });
  }).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const dir = folder({ cabin: { ...DEMO, send: [{ plug: "webhook", url: `${base}/hook`, secret: "s" }, { plug: "home_assistant", url: `${base}/api/webhook/gp` }] } });
    const store = fileStore(path.join(dir, "data", "store.json"));
    const soon = (await staysFor(loadRentals()[0])).stays[0];
    const now = new Date(Date.parse(soon.startsAt) + 60_000);

    delete process.env.GUESTPASS_SANDBOX;
    const dry = await tick(now, store);
    assert.ok(dry.sandbox && dry.wouldSend.length >= 2);
    assert.equal(hits.length, 0);

    process.env.GUESTPASS_SANDBOX = "off";
    const bad = await tick(now, store);
    assert.equal(bad.sent.length, 0);
    assert.ok(bad.failed.length >= 2);
    assert.ok(!bad.failed.join().includes(base), "a failure must not print the link");

    status = 200;
    hits.length = 0;
    const good = await tick(now, store);
    assert.equal(good.sent.length, bad.failed.length);
    const signed = hits.find((h) => h.url === "/hook")!;
    assert.ok(verify(signed.body, "s", signed.sig!));
    assert.equal(JSON.parse(hits.find((h) => h.url === "/api/webhook/gp")!.body).rental, "cabin");
    assert.equal((await tick(now, store)).sent.length, 0);
  } finally {
    server.close();
    process.env.GUESTPASS_SANDBOX = "on";
  }
});

test("the file store drops repeats, keeps the newest first, and survives a burst", async () => {
  const s = fileStore(path.join(folder({}), "data", "store.json"));
  const sig = (n: number) => ({ id: `e${n}`, kind: "noise" as const, at: new Date(Date.UTC(2027, 0, 1, 0, n)).toISOString(), device: "Hall", value: n, detail: { guest: "private" } });
  const added = await Promise.all([1, 3, 2, 3].map((n) => s.addSignal("cabin", sig(n))));
  assert.deepEqual(added, [true, true, true, false]);
  const got = await s.signals("cabin", 2);
  assert.deepEqual(got.map((x) => x.value), [3, 2]);
  assert.doesNotMatch(JSON.stringify(got), /private/);
});

test("the Supabase store: key headers for both kinds of key, and repeats", async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  let reply = "[{}]";
  const f = (async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response(reply); }) as unknown as typeof fetch;
  const signal = { id: "1", kind: "smoke" as const, at: "2027-01-01T00:00:00Z", device: "Hall" };
  assert.equal(await supabaseStore("https://x.example.com/", "sb_secret_abc", f).addSignal("cabin", signal), true);
  assert.equal(calls[0].url, "https://x.example.com/rest/v1/guestpass_signals?on_conflict=rental_id,id");
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, undefined);
  reply = "[]";
  assert.equal(await supabaseStore("https://x.example.com", "eyJabc", f).claimEvent("e"), false);
  assert.equal((calls[1].init.headers as Record<string, string>).Authorization, "Bearer eyJabc");
});

test("the new-rental template is valid", async () => {
  const { default: t } = await import("../templates/rental.json", { with: { type: "json" } });
  assert.ok(RentalFileSchema.safeParse({ ...t, name: "X", timezone: "UTC" }).success);
});
