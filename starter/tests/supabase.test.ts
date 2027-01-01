/**
 * The Supabase store against a real database and PostgREST, the API Supabase
 * runs. Skipped unless TEST_POSTGREST_URL is set; CI sets it.
 */
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { StoreError, supabaseStore } from "../lib/store.ts";

const url = process.env.TEST_POSTGREST_URL;
const b64 = (x: object) => Buffer.from(JSON.stringify(x)).toString("base64url");
const key = (role: string) => {
  const body = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ role })}`;
  return `${body}.${createHmac("sha256", process.env.TEST_JWT_SECRET ?? "").update(body).digest("base64url")}`;
};
// Supabase serves PostgREST under /rest/v1. By itself it sits at the root.
const atRoot: typeof fetch = (to, init) => fetch(String(to).replace("/rest/v1/", "/"), init);

test("the Supabase store works against a real database", { skip: !url }, async () => {
  const s = supabaseStore(url!, key("service_role"), atRoot);
  const rental = `cabin ${Date.now()}`;
  const signal = { id: "a", kind: "door_opened" as const, at: "2027-01-02T10:00:00-08:00", device: "Front door" };
  assert.equal(await s.addSignal(rental, signal), true);
  assert.equal(await s.addSignal(rental, signal), false);
  assert.equal(await s.addSignal(rental, { ...signal, id: "b", kind: "temperature", at: "2027-01-02T19:00:00Z", value: 68.5, detail: { battery: 90 } }), true);
  assert.deepEqual(await s.signals(rental, 10), [
    { id: "b", kind: "temperature", at: "2027-01-02T19:00:00.000Z", device: "Front door", value: 68.5 },
    { id: "a", kind: "door_opened", at: "2027-01-02T18:00:00.000Z", device: "Front door", value: null },
  ]);
  assert.equal((await s.signals(rental, 1)).length, 1);

  const event = `stay.ended:${rental}`;
  assert.equal(await s.claimEvent(event), true);
  assert.equal(await s.claimEvent(event), false);
  await s.releaseEvent(event);
  assert.equal(await s.claimEvent(event), true);
});

test("the public key can't read or write", { skip: !url }, async () => {
  const s = supabaseStore(url!, key("anon"), atRoot);
  await assert.rejects(s.signals("cabin", 1), StoreError);
  await assert.rejects(s.claimEvent("x"), StoreError);
});
